// Web Bluetooth API Types (since they are not always available in standard lib)
export interface BluetoothRemoteGATTCharacteristic {
  writeValue(value: BufferSource): Promise<void>;
  writeValueWithResponse(value: BufferSource): Promise<void>;
  writeValueWithoutResponse(value: BufferSource): Promise<void>;
  readValue(): Promise<DataView>;
  startNotifications(): Promise<BluetoothRemoteGATTCharacteristic>;
  stopNotifications(): Promise<BluetoothRemoteGATTCharacteristic>;
  addEventListener(type: string, listener: EventListener): void;
  uuid: string;
}

export interface BluetoothRemoteGATTService {
  getCharacteristic(characteristic: string | number): Promise<BluetoothRemoteGATTCharacteristic>;
  uuid: string;
}

export interface BluetoothRemoteGATTServer {
  connect(): Promise<BluetoothRemoteGATTServer>;
  disconnect(): void;
  getPrimaryService(service: string | number): Promise<BluetoothRemoteGATTService>;
  connected: boolean;
}

export interface BluetoothDevice {
  id: string;
  name?: string;
  gatt?: BluetoothRemoteGATTServer;
  addEventListener(type: string, listener: EventListener): void;
}

export interface BluetoothRequestDeviceOptions {
  filters?: Array<{ name?: string; namePrefix?: string; services?: Array<string | number> }>;
  optionalServices?: Array<string | number>;
  acceptAllDevices?: boolean;
}

export interface NavigatorBluetooth {
  requestDevice(options: BluetoothRequestDeviceOptions): Promise<BluetoothDevice>;
}

// Extend global navigator
declare global {
  interface Navigator {
    bluetooth: NavigatorBluetooth;
  }
}

// App Specific Types
export interface ControlState {
  steering: number; // -90 (Left) to 90 (Right)
  throttle: number; // 0 to 100 (Pedal Position)
}

export interface LightState {
  headlights: boolean;
  leftTurn: boolean;
  rightTurn: boolean;
  hazard: boolean;
}

export type Gear = 'P' | 'R' | 'N' | 'D';

export interface LogEntry {
  id: string;
  timestamp: Date;
  message: string;
  type: 'info' | 'error' | 'success';
}

export interface CopilotMessage {
  role: 'user' | 'model';
  text: string;
}

export interface ComponentPosition {
  x: number; // Percentage 0-100
  y: number; // Percentage 0-100
}

export interface LayoutMap {
  [key: string]: ComponentPosition;
}