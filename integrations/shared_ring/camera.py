from homeassistant.components.camera import Camera, CameraEntityFeature, WebRTCAnswer, WebRTCCandidate, WebRTCError
from homeassistant.core import callback
from homeassistant.exceptions import HomeAssistantError
from ring_doorbell import RingDoorBell
from webrtc_models import RTCIceCandidateInit
from . import SharedEntity, client


async def async_setup_entry(hass, entry, async_add_entities):
    async_add_entities([DoorCamera(entry.runtime_data)])


class DoorCamera(SharedEntity, Camera):
    _attr_name = "Live view"

    def __init__(self, coordinator):
        Camera.__init__(self)
        SharedEntity.__init__(self,coordinator,"door","live_view")
        self._attr_supported_features = CameraEntityFeature.STREAM
        self.sessions = {}

    @property
    def available(self):
        return super().available and self.coordinator.data["door"]["online"]

    async def async_camera_image(self,width=None,height=None):
        return None

    async def async_handle_async_webrtc_offer(self, offer_sdp, session_id, send_message):
        if not self.available or "a=sendrecv" in offer_sdp or "a=sendonly" in offer_sdp:
            raise HomeAssistantError("Only receive-only video is available")
        settings = self.coordinator.settings
        device = RingDoorBell(client(self.hass,settings["source"]), settings["door"], shared=True)
        self.sessions[session_id] = device

        def event(msg):
            if msg.error_code:
                send_message(WebRTCError("ring_error","Ring could not start live view"))
            elif msg.answer:
                send_message(WebRTCAnswer(msg.answer))
            elif msg.candidate:
                send_message(WebRTCCandidate(RTCIceCandidateInit(msg.candidate,sdp_m_line_index=msg.sdp_m_line_index or 0)))
        try:
            await device.generate_async_webrtc_stream(offer_sdp,session_id,event,keep_alive_timeout=300)
        except Exception as exc:
            self.close_webrtc_session(session_id)
            raise HomeAssistantError("Ring video failed: "+type(exc).__name__) from None

    async def async_on_webrtc_candidate(self, session_id, candidate):
        if device := self.sessions.get(session_id):
            await device.on_webrtc_candidate(session_id,candidate.candidate,candidate.sdp_m_line_index or 0)

    @callback
    def close_webrtc_session(self, session_id):
        if device := self.sessions.pop(session_id,None):
            device.sync_close_webrtc_stream(session_id)

    async def async_will_remove_from_hass(self):
        for sid in list(self.sessions):
            self.close_webrtc_session(sid)
        await super().async_will_remove_from_hass()
