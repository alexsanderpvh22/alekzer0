import { BluetoothRemoteGATTCharacteristic, BluetoothDevice } from '../types';

// Nordic UART Service UUIDs - Standard for many ESP32 BLE Serial examples
export const SERVICE_UUID = "6e400001-b5a3-f393-e0a9-e50e24dcca9e";
export const CHARACTERISTIC_TX_UUID = "6e400002-b5a3-f393-e0a9-e50e24dcca9e"; // Write to this (Phone -> ESP32)
export const CHARACTERISTIC_RX_UUID = "6e400003-b5a3-f393-e0a9-e50e24dcca9e"; // Read from this (ESP32 -> Phone)

type DataCallback = (data: string) => void;

class BluetoothService {
  private device: BluetoothDevice | null = null;
  private txCharacteristic: BluetoothRemoteGATTCharacteristic | null = null;
  private rxCharacteristic: BluetoothRemoteGATTCharacteristic | null = null;
  private isConnected: boolean = false;
  private onReceiveCallback: DataCallback | null = null;

  public async connect(): Promise<void> {
    if (!navigator.bluetooth) {
      throw new Error("Bluetooth não suportado. Por favor use Chrome/Edge no Android ou Desktop.");
    }

    try {
      console.log("Requesting Bluetooth Device...");
      this.device = await navigator.bluetooth.requestDevice({
        filters: [
            { namePrefix: "ESP32" }, 
            { namePrefix: "RC" }, 
            { namePrefix: "Titan" }, 
            { namePrefix: "Berwal" }, 
            { namePrefix: "BW" }
        ],
        optionalServices: [SERVICE_UUID],
        acceptAllDevices: false
      });

      if (!this.device.gatt) {
        throw new Error("O dispositivo não suporta GATT.");
      }

      console.log("Connecting to GATT Server...");
      const server = await this.device.gatt.connect();

      console.log("Getting Service...");
      const service = await server.getPrimaryService(SERVICE_UUID);

      console.log("Getting TX Characteristic...");
      this.txCharacteristic = await service.getCharacteristic(CHARACTERISTIC_TX_UUID);

      // Try to get RX Characteristic for Telemetry (Temp)
      try {
          console.log("Getting RX Characteristic...");
          this.rxCharacteristic = await service.getCharacteristic(CHARACTERISTIC_RX_UUID);
          
          if (this.rxCharacteristic) {
              await this.rxCharacteristic.startNotifications();
              this.rxCharacteristic.addEventListener('characteristicvaluechanged', this.handleCharacteristicValueChanged.bind(this));
              console.log("RX Notifications started");
          }
      } catch (e) {
          console.warn("Could not setup RX characteristic. Telemetry might not work.", e);
      }

      this.isConnected = true;
      this.device.addEventListener('gattserverdisconnected', this.handleDisconnect.bind(this));

    } catch (error: any) {
      console.error("Bluetooth Connection Error:", error);
      if (error.name === 'NotFoundError') {
        throw new Error("Nenhum dispositivo selecionado ou encontrado.");
      } else if (error.name === 'SecurityError') {
        throw new Error("Falha na verificação de segurança. Certifique-se de estar usando HTTPS ou Localhost.");
      } else if (!navigator.bluetooth) {
        throw new Error("Adaptador Bluetooth não disponível neste contexto.");
      } else {
        throw new Error(error.message || "Falha na conexão.");
      }
    }
  }

  public disconnect(): void {
    if (this.device && this.device.gatt && this.device.gatt.connected) {
      this.device.gatt.disconnect();
    }
    this.device = null;
    this.txCharacteristic = null;
    this.rxCharacteristic = null;
    this.isConnected = false;
  }

  private handleDisconnect() {
    console.log('Device disconnected');
    this.isConnected = false;
  }

  private handleCharacteristicValueChanged(event: any) {
      const value = event.target.value;
      const decoder = new TextDecoder('utf-8');
      const text = decoder.decode(value);
      
      if (this.onReceiveCallback) {
          this.onReceiveCallback(text);
      }
  }

  public setOnReceiveCallback(callback: DataCallback) {
      this.onReceiveCallback = callback;
  }

  public async sendControl(steering: number, throttle: number, lights: number): Promise<void> {
    if (!this.txCharacteristic || !this.isConnected) {
      return;
    }

    const servoAngle = Math.round(steering + 90);
    const throttleValue = Math.round(throttle);
    const lightsValue = Math.round(lights);

    // Protocol: s = servo, t = throttle, l = lights (bitmask)
    const command = `{"s":${servoAngle},"t":${throttleValue},"l":${lightsValue}}`;
    const encoder = new TextEncoder();
    const data = encoder.encode(command);

    try {
      await this.txCharacteristic.writeValueWithoutResponse(data);
    } catch (error) {
      console.warn("Write failed, attempting standard write...", error);
      try {
        await this.txCharacteristic.writeValue(data);
      } catch (e) {
        console.error("Failed to send command", e);
      }
    }
  }

  public getConnectionStatus(): boolean {
    return this.isConnected;
  }
}

export const bluetoothService = new BluetoothService();