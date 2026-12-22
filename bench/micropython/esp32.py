# Mémoire NVS : conservée quand l'appareil s'éteint.
from _bench import host


class NVS:
    def __init__(self, namespace):
        self._prefix = "py:" + namespace + "/"

    def _get(self, key):
        v = host.nvs_get(self._prefix + key)
        if v is None:
            raise OSError(-4354, "ESP_ERR_NVS_NOT_FOUND")
        return v

    def set_i32(self, key, value):
        host.nvs_put(self._prefix + key, str(int(value)))

    def get_i32(self, key):
        return int(self._get(key))

    def set_blob(self, key, value):
        host.nvs_put(self._prefix + key, bytes(value).hex())

    def get_blob(self, key, buffer):
        data = bytes.fromhex(self._get(key))
        buffer[: len(data)] = data
        return len(data)

    def erase_key(self, key):
        self._get(key)
        host.nvs_remove(self._prefix + key)

    def commit(self):
        pass
