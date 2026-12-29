from homeassistant.components.sensor import SensorEntity, SensorDeviceClass, SensorStateClass
from . import SharedEntity


async def async_setup_entry(hass, entry, async_add_entities):
    async_add_entities([Battery(entry.runtime_data, "door", "battery")])


class Battery(SharedEntity, SensorEntity):
    _attr_device_class = SensorDeviceClass.BATTERY
    _attr_state_class = SensorStateClass.MEASUREMENT
    _attr_native_unit_of_measurement = "%"
    _attr_name = "Battery"

    @property
    def native_value(self):
        return self.coordinator.data.get("door", {}).get("battery")
