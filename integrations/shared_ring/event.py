"""Read only fresh presses for the pinned door, without storing Ring history."""
import asyncio
from datetime import timedelta, datetime, timezone
import logging

from homeassistant.components.event import EventEntity, EventDeviceClass, DoorbellEventType
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.event import async_track_time_interval
from ring_doorbell.const import KIND_DING, LOCATIONS_HISTORY_ENDPOINT
from . import DOMAIN, client

_LOGGER = logging.getLogger(__name__)


async def async_setup_entry(hass, entry, async_add_entities):
    async_add_entities([FrontDoor(entry.data["source"], int(entry.data["door"]), entry.data["location"])])


class FrontDoor(EventEntity):
    _attr_device_class = EventDeviceClass.DOORBELL
    _attr_event_types = [DoorbellEventType.RING]
    _attr_has_entity_name = True
    _attr_name = "Press"
    _attr_should_poll = False
    _attr_available = False

    def __init__(self, source, key, location):
        self.location = location
        self.source = source
        self.key = key
        self.last = datetime.now(timezone.utc)
        self._attr_unique_id = f"{key}-press"
        self._attr_device_info = DeviceInfo(identifiers={(DOMAIN, str(key))})
        self.failures = 0
        self.skip = 0

    async def async_added_to_hass(self):
        await super().async_added_to_hass()
        self.async_on_remove(async_track_time_interval(self.hass, self.poll, timedelta(minutes=1)))
        await self.poll(datetime.now(timezone.utc))

    async def poll(self, now):
        if self.skip:
            self.skip -= 1
            return
        try:
            async with asyncio.timeout(12):
                response = await client(self.hass, self.source).async_query(
                    LOCATIONS_HISTORY_ENDPOINT.format(self.location), extra_params={"limit": 10})
                rows = response.json()
                if isinstance(rows, dict):
                    rows = rows.get("events", rows.get("history", rows.get("items")))
                if not isinstance(rows, list):
                    raise ValueError()
                if rows and not any("doorbot_id" in x or "device_id" in x or "device" in x for x in rows):
                    raise ValueError()
                self.accept(rows, now)
                self._attr_available = True
                self.failures = 0
        except Exception as exc:
            if not self.failures:
                _LOGGER.warning("Doorbell history unavailable (%s, %s)", type(exc).__name__, getattr(exc.__cause__, "status", "no status"))
            self.failures += 1
            self.skip = min(60, 2 ** min(6, self.failures))
            self._attr_available = False
        self.async_write_ha_state()

    def accept(self, rows, now):
        for item in reversed(rows):
            dev = item.get("device") or {}
            ident = item.get("doorbot_id") or item.get("device_id") or dev.get("id")
            if str(ident) != str(self.key) or str(item.get("event_type", "")).lower() not in {KIND_DING, "doorbell_press", "doorbell_ring"}:
                continue
            stamp = item["start_time"]
            when = datetime.fromisoformat(stamp)
            if self.last < when and 0 <= (now - when).total_seconds() <= 100:
                self.last = when
                self._trigger_event(DoorbellEventType.RING)
