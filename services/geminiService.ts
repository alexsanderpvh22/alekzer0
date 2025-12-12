import { GoogleGenAI } from "@google/genai";
import { SERVICE_UUID, CHARACTERISTIC_TX_UUID } from "./bluetoothService";

const initializeGenAI = () => {
  if (!process.env.API_KEY) {
    throw new Error("API Key not found");
  }
  return new GoogleGenAI({ apiKey: process.env.API_KEY });
};

export const generateMechanicResponse = async (userPrompt: string): Promise<string> => {
  try {
    const ai = initializeGenAI();

    const systemInstruction = `
    You are 'Mecânico Titan', an expert in ESP32, Arduino C++, and RC electronics. 
    You speak Portuguese (Brazil).
    Your goal is to help the user build the firmware for their RC truck so it works with this React web app.
    
    CRITICAL TECHNICAL SPECS:
    1. The Web App sends data via Bluetooth Low Energy (BLE).
    2. Service UUID: "${SERVICE_UUID}"
    3. Characteristic UUID (Write): "${CHARACTERISTIC_TX_UUID}"
    4. Data Format: JSON string like '{"s": 90, "t": 0}' 
       - 's' is steering servo angle (0 to 180).
       - 't' is throttle (-100 to 100).
    5. Hardware: ESP32 WROOM, Servo on a GPIO (default 13), ESC/DC Motor on a GPIO (default 12/14 for H-bridge or PWM).

    If the user asks for code, provide a complete, compile-ready Arduino sketch using the <BLEDevice.h>, <BLEUtils.h>, <BLEServer.h>, and <ESP32Servo.h> libraries.
    Ensure the sketch parses the JSON properly (using ArduinoJson or manual parsing).
    
    Keep responses concise, helpful, and technically accurate. Use Markdown for code blocks.
    `;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: userPrompt,
      config: {
        systemInstruction: systemInstruction,
        thinkingConfig: { thinkingBudget: 0 } // Disable thinking for faster response on simple queries
      }
    });

    return response.text || "Não consegui gerar uma resposta. Verifique os logs.";
  } catch (error) {
    console.error("Gemini API Error:", error);
    return "Erro ao conectar ao Mecânico IA. Verifique sua chave API.";
  }
};