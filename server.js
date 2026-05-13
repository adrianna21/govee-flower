const express = require('express');
const path = require('path');
const app = express();
const PORT = process.env.PORT || 3000;

const GOVEE_API_KEY = process.env.GOVEE_API_KEY;
const GOVEE_DEVICE_MAC = process.env.GOVEE_DEVICE_MAC || '0B:92:C6:75:7E:0E:1F:2A';
const GOVEE_DEVICE_SKU = process.env.GOVEE_DEVICE_SKU || 'H70B3';
const RAILWAY_DATA_URL = process.env.RAILWAY_DATA_URL || 'https://web-production-e1116.up.railway.app/data';
const POLL_INTERVAL = 2000;

const COLOR_MAP = {
  1: { r: 220, g: 80,  b: 80,  name: 'red'    },
  2: { r: 50,  g: 185, b: 235, name: 'blue'   },
  3: { r: 240, g: 170, b: 40,  name: 'yellow' },
  4: { r: 80,  g: 195, b: 100, name: 'green'  },
  5: { r: 160, g: 120, b: 230, name: 'purple' },
};

function rgbToInt(r, g, b) {
  return (r << 16) | (g << 8) | b;
}

async function setGoveeColor(r, g, b) {
  if (!GOVEE_API_KEY) {
    console.warn('No GOVEE_API_KEY set — skipping light control');
    return;
  }
  try {
    const res = await fetch('https://openapi.api.govee.com/router/api/v1/device/control', {
      method: 'POST',
      headers: {
        'Govee-API-Key': GOVEE_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        requestId: Date.now().toString(),
        payload: {
          sku: GOVEE_DEVICE_SKU,
          device: GOVEE_DEVICE_MAC,
          capability: {
            type: 'devices.capabilities.color_setting',
            instance: 'colorRgb',
            value: rgbToInt(r, g, b),
          },
        },
      }),
    });
    const data = await res.json();
    console.log(`Govee response:`, JSON.stringify(data));
  } catch (err) {
    console.error('Govee API error:', err.message);
  }
}

let lastId = null;

async function pollRailway() {
  try {
    const res = await fetch(RAILWAY_DATA_URL);
    const data = await res.json();
    if (!Array.isArray(data) || data.length === 0) return;

    const latest = data[data.length - 1];

    if (lastId === null) {
      lastId = latest.id;
      console.log(`Startup — current latest id: ${lastId}`);
      return;
    }

    if (latest.id !== lastId) {
      lastId = latest.id;
      const color = COLOR_MAP[latest.button_value];
      if (color) {
        console.log(`New press! button=${latest.button_value} (${color.name}) id=${latest.id}`);
        await setGoveeColor(color.r, color.g, color.b);
      } else {
        console.warn(`Unknown button_value: ${latest.button_value}`);
      }
    }
  } catch (err) {
    console.error('Poll error:', err.message);
  }
}

app.use(express.static(path.join(__dirname, 'public')));
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

app.listen(PORT, () => {
  console.log(`Flower display running on port ${PORT}`);
  console.log(`Polling: ${RAILWAY_DATA_URL}`);
  console.log(`Govee device: ${GOVEE_DEVICE_SKU} @ ${GOVEE_DEVICE_MAC}`);
  pollRailway();
  setInterval(pollRailway, POLL_INTERVAL);
});
