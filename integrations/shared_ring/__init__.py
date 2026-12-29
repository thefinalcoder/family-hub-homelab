"""Read-only shared location support using the existing HA Ring client."""
from datetime import timedelta
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed, CoordinatorEntity
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.exceptions import ConfigEntryNotReady
import asyncio
import logging

DOMAIN = "shared_ring"
PLATFORMS = ["camera", "sensor", "binary_sensor", "event"]
LOGGER = logging.getLogger(__name__)


def client(hass, source):
    entry = hass.config_entries.async_get_entry(source)
    if entry and entry.domain == "ring" and entry.state.value == "loaded":
        return entry.runtime_data.api
    raise ConfigEntryNotReady("The linked Ring account is unavailable")


async def discover(api, pinned=None):
    async with asyncio.timeout(15):
        locations = (await api._async_query("/location_info/v3/locations")).json()["user_locations"]
        keys = [loc["location_id"] for loc in locations if
                (loc["location_id"] == pinned["location"] if pinned else loc["name"] == "Example Home")]
        if len(keys) != 1:
            raise UpdateFailed("Example Home is missing or ambiguous")
        result = (await api._async_query("/device_info/v3/devices")).json()
    devices = {}
    for item in result["devices"]:
        if item.get("location_id") != keys[0] or item.get("deactivated_at"):
            continue
        labels = {"door": "Demo Doorbell", "chime": "Demo Chime"}
        category = next((role for role in labels
                         if item["id"] == pinned.get(role)), None) if pinned else next(
            (role for role, label in labels.items() if item.get("description") == label), None)
        if not category:
            continue
        if pinned:
            if item["id"] != pinned.get(category):
                continue
        elif item.get("description") != {"door":"Demo Doorbell","chime":"Demo Chime"}[category]:
            continue
        if category in devices:
            raise UpdateFailed("Ambiguous device")
        ops = result.get("device_operation_sets", {}).get(str(item.get("operation_set")), {})
        if category == "door" and "device_live_view" not in ops:
            continue
        battery = str(item.get("battery_life",""))
        devices[category] = dict(id=item["id"], online=(item.get("alerts") or {}).get("connection") == "online",
                                 battery=int(battery) if battery.isdecimal() and int(battery)<=100 else None)
    return keys[0], devices


class SharedCoordinator(DataUpdateCoordinator):
    def __init__(self, hass, entry):
        super().__init__(hass, LOGGER, name=DOMAIN, config_entry=entry, update_interval=timedelta(minutes=2))
        self.settings = entry.data

    async def _async_update_data(self):
        try:
            api = client(self.hass, self.settings["source"])
            _, data = await discover(api, self.settings)
            return data
        except Exception as exc:
            raise UpdateFailed("Ring discovery failed: " + type(exc).__name__) from None


class SharedEntity(CoordinatorEntity):
    _attr_has_entity_name = True

    def __init__(self, coordinator, kind, suffix):
        super().__init__(coordinator)
        self.kind = kind
        key = str(coordinator.settings[kind])
        self._attr_unique_id = key + "-" + suffix
        self._attr_device_info = DeviceInfo(identifiers={(DOMAIN, key)},manufacturer="Ring",
            name="Demo Doorbell" if kind=="door" else "Demo Chime",
            model="Doorbell" if kind=="door" else "Chime",suggested_area="Example Home")

    @property
    def available(self):
        return super().available and self.kind in self.coordinator.data


async def async_setup_entry(hass, entry):
    coordinator = SharedCoordinator(hass, entry)
    await coordinator.async_config_entry_first_refresh()
    entry.runtime_data = coordinator
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


async def async_unload_entry(hass, entry):
    return await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
