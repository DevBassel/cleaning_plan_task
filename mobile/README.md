# Mobile

## Prerequisites

- Node.js 20+
- pnpm
- Expo Go app on a device, or an Android emulator / iOS simulator
- Running API

## Install

```bash
cd mobile
pnpm install
```

## Configure

```bash
cp .env.example .env
```

Set `EXPO_PUBLIC_API_URL` in `.env` to an API URL the device/emulator can reach:

| Target | Value |
| --- | --- |
| Android emulator | `http://10.0.2.2:4000/api/v1` |
| iOS simulator | `http://localhost:4000/api/v1` |
| Physical device | `http://<your-computer-lan-ip>:4000/api/v1` |

## Run

Start the Expo dev server:

```bash
pnpm start
```

Then scan the QR code with Expo Go, or launch a platform directly:

```bash
pnpm android
pnpm ios   # macOS only
```
