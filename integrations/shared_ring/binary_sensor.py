from homeassistant.components.binary_sensor import BinarySensorEntity, BinarySensorDeviceClass
from . import SharedEntity


async def async_setup_entry(hass, entry, async_add_entities):
    async_add_entities([Online(entry.runtime_data,k,"online") for k in ("door","chime") if k in entry.data])


class Online(SharedEntity, BinarySensorEntity):
    _attr_device_class = BinarySensorDeviceClass.CONNECTIVITY
    _attr_name = "Connection"

    @property
    def is_on(self):
        return self.coordinator.data.get(self.kind,{}).get("online")
