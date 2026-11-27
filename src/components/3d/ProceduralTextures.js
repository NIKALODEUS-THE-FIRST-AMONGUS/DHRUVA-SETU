import * as THREE from 'three';

// Textures that are painted once, in the browser, and kept: brushed metal and the helipad and flag of
// the shore station, and the pelt of the seals.
const _textureCache = new Map();

// 2. Anisotropic Brushed Titanium & Aluminum Map
export function generateBrushedMetalMap() {
  if (_textureCache.has('brushedMetal')) return _textureCache.get('brushedMetal');
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  // Longitudinal brushed grooves
  for (let i = 0; i < size; i++) {
    const darkness = 110 + Math.random() * 45;
    ctx.strokeStyle = `rgb(${darkness},${darkness},${darkness})`;
    ctx.lineWidth = 1 + Math.random() * 2;
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 6);
  texture.needsUpdate = true;
  _textureCache.set('brushedMetal', texture);
  return texture;
}

// 4B. Photorealistic Antarctic Weddell Seal Mottled Pelt Albedo Map
export function generateWeddellSealPelt() {
  if (_textureCache.has('weddellSealPelt')) return _textureCache.get('weddellSealPelt');
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Base dorsal-to-ventral smooth gradient (Dark slate back -> Pale silvery belly)
  const baseGrad = ctx.createLinearGradient(0, 0, 0, size);
  baseGrad.addColorStop(0.00, '#111827'); // Deep dorsal charcoal
  baseGrad.addColorStop(0.25, '#1e293b'); // Rich slate grey
  baseGrad.addColorStop(0.50, '#334155'); // Mid-flank cool grey
  baseGrad.addColorStop(0.75, '#64748b'); // Lower flank silvery grey
  baseGrad.addColorStop(1.00, '#94a3b8'); // Pale ventral blubber belly
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  // Layer 1: Large soft mottled patches (Weddell seal signature dappling)
  for (let i = 0; i < 90; i++) {
    const px = Math.random() * size;
    // Concentrate dapples along midriff and flanks
    const py = (0.25 + Math.random() * 0.65) * size;
    const radX = 14 + Math.random() * 32;
    const radY = 8 + Math.random() * 18;
    const rot = (Math.random() - 0.5) * 0.8;

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(rot);

    const isLightDapple = Math.random() > 0.45;
    ctx.fillStyle = isLightDapple ? 'rgba(226, 232, 240, 0.28)' : 'rgba(15, 23, 42, 0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 0, radX, radY, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Layer 2: Fine dark leopard-like rosettes and speckles
  for (let j = 0; j < 450; j++) {
    const sx = Math.random() * size;
    const sy = (0.15 + Math.random() * 0.80) * size;
    const r = 2.0 + Math.random() * 5.5;

    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(15, 23, 42, 0.45)' : 'rgba(241, 245, 249, 0.30)';
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Layer 3: Organic wet hair grain overlay
  const imgData = ctx.getImageData(0, 0, size, size);
  const data = imgData.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const grain = (Math.random() - 0.5) * 12.0;
      data[idx] = Math.min(255, Math.max(0, data[idx] + grain));
      data[idx + 1] = Math.min(255, Math.max(0, data[idx + 1] + grain));
      data[idx + 2] = Math.min(255, Math.max(0, data[idx + 2] + grain));
    }
  }
  ctx.putImageData(imgData, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  _textureCache.set('weddellSealPelt', texture);
  return texture;
}

// 6C. Official Bharati Station Concrete Helipad Texture
export function generateHelipadTexture() {
  if (_textureCache.has('helipad')) return _textureCache.get('helipad');
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Weathered concrete base
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, size, size);

  // Outer yellow safety circle
  const center = size / 2;
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(center, center, 210, 0, Math.PI * 2);
  ctx.stroke();

  // White inner circle
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(center, center, 175, 0, Math.PI * 2);
  ctx.stroke();

  // Bold White 'H' Landing Target
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 180px "Inter", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('H', center, center);

  // Heliport ID marking
  ctx.font = 'bold 24px "JetBrains Mono", monospace';
  ctx.fillStyle = '#facc15';
  ctx.fillText('BHARATI STATION HELIPORT', center, 65);
  ctx.fillText('NCPOR // 69°24\'S 76°11\'E', center, size - 45);

  const texture = new THREE.CanvasTexture(canvas);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  _textureCache.set('helipad', texture);
  return texture;
}

// 8. Authentic Indian Tricolor Flag (Tiranga) with 24-spoke Ashoka Chakra
export function generateIndianFlagTexture() {
  if (_textureCache.has('indianFlag')) return _textureCache.get('indianFlag');
  const width = 600;
  const height = 400; // Standard 3:2 flag ratio
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  const stripeH = height / 3;

  // 1. Saffron (Top)
  ctx.fillStyle = '#FF9933';
  ctx.fillRect(0, 0, width, stripeH);

  // 2. White (Middle)
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, stripeH, width, stripeH);

  // 3. India Green (Bottom)
  ctx.fillStyle = '#128807';
  ctx.fillRect(0, stripeH * 2, width, stripeH);

  // 4. Ashoka Chakra (Navy Blue 24-spoke wheel in center of white band)
  const centerX = width / 2;
  const centerY = height / 2;
  const radius = stripeH * 0.42;

  ctx.strokeStyle = '#000088';
  ctx.lineWidth = 3.5;

  // Outer ring
  ctx.beginPath();
  ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
  ctx.stroke();

  // Central hub
  ctx.fillStyle = '#000088';
  ctx.beginPath();
  ctx.arc(centerX, centerY, radius * 0.18, 0, Math.PI * 2);
  ctx.fill();

  // 24 Spokes
  ctx.lineWidth = 1.8;
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(centerX, centerY);
    ctx.lineTo(
      centerX + Math.cos(angle) * radius,
      centerY + Math.sin(angle) * radius
    );
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  _textureCache.set('indianFlag', texture);
  return texture;
}
