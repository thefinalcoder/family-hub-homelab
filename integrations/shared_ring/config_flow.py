from homeassistant.config_entries import ConfigFlow
from . import DOMAIN, client, discover


class SharedRingFlow(ConfigFlow, domain=DOMAIN):
    VERSION = 1

    async def async_step_user(self, user_input=None):
        await self.async_set_unique_id("example-home")
        self._abort_if_unique_id_configured()
        entries = self.hass.config_entries.async_entries("ring")
        if len(entries) != 1:
            return self.async_abort(reason="account_ambiguous")
        source = entries[0].entry_id
        location, devices = await discover(client(self.hass, source))
        if "door" not in devices:
            return self.async_abort(reason="no_authorized_camera")
        return self.async_create_entry(title="Example Home", data={
            "location": location, "source": source, **{key:v["id"] for key,v in devices.items()}})
