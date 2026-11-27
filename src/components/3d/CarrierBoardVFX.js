import * as THREE from 'three';
import { cadGeometry } from './cad/cadGeometry';
import { CARRIER } from './cad/carrierRevC';
import { MM, WATERLINE_MM, at, consolidate } from './DhruvaHullVFX';
import frontPicture from './cad/carrier_top.png';
import backPicture from './cad/carrier_bottom.png';

/**
 * The blade: carrier DHRUVA-C1 Rev C on its printed tray, as it hangs in the cone bay of the hull.
 *
 * The tray is the mesh of its print file. The board is drawn from the routed board file: its two
 * faces are KiCad's own pictures of it, and every part on its front stands where the file puts it
 * (cad/carrierRevC.js). Heights are the nominal heights of the packages.
 *
 * The boards that plug into the sockets are not in the board file. The ESP32-S3 development board
 * and the NUCLEO-L432KC lie flat on their two rows, with the outlines their makers publish
 * (Espressif's drawing of the DevKitC-1; figure 5 of ST's manual UM1956). The five small modules are
 * drawn at their usual sizes and stand on edge, because laid flat they would not fit between the
 * sockets (project file, §6.6).
 *
 * In the hull the board stands upright on the +x side, its back 63 mm from the axis, antenna edge up
 * and connector edge down, the parts facing the hull wall. A point of the board, x to the right and y
 * downward in millimetres as KiCad shows it, is at y = x - 52.5 and z = 273 - y of the model.
 */
const BOARD_BACK = 63;
const BOARD_FRONT = BOARD_BACK + CARRIER.thickness;
const BOARD_TOP = 273;
const SOCKET = 8.5; // height of a 2.54 mm socket strip
const SEATED = 11; // underside of a board plugged into such a strip

export function buildCarrierBlade() {
  const blade = new THREE.Group();
  blade.name = 'blade';

  // ── Materials, one set for each part of the registry.
  const matt = (color, roughness = 0.6, metalness = 0.0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const trayPrint = matt(0xc9cecb, 0.74);
  const carrier = {
    body: matt(0x17191b, 0.5),
    cream: matt(0xe7e0cc, 0.6),
    tan: matt(0xa98b5e, 0.55),
    metal: matt(0xc3c8cc, 0.3, 0.9),
    yellow: matt(0xe5b92a, 0.5),
    violet: matt(0x7a4fb3, 0.35),
    red: matt(0xc0392b, 0.5),
    blue: matt(0x2c63b8, 0.5),
    edge: matt(0x49603f, 0.7),
  };

  /** A box on the front of the board: its extent on the board, and from which height to which. */
  const boxes = [];
  function box(left, right, top, bottom, from, to, material, partId) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry((to - from) * MM, (bottom - top) * MM, (right - left) * MM),
      material,
    );
    at(BOARD_FRONT + (from + to) / 2, (left + right) / 2 - CARRIER.width / 2, BOARD_TOP - (top + bottom) / 2, mesh.position);
    mesh.userData.partId = partId;
    boxes.push(mesh);
    return mesh;
  }
  /** A cylinder standing on the board. */
  function stud(x, y, radius, from, to, material, partId, sides = 16) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius * MM, radius * MM, (to - from) * MM, sides), material);
    mesh.rotation.z = -Math.PI / 2;
    at(BOARD_FRONT + (from + to) / 2, x - CARRIER.width / 2, BOARD_TOP - y, mesh.position);
    mesh.userData.partId = partId;
    boxes.push(mesh);
    return mesh;
  }

  // ── Tray, from its print file.
  const tray = new THREE.Mesh(cadGeometry('blade_tray', WATERLINE_MM), trayPrint);
  tray.name = 'blade_tray';
  tray.userData.partId = 'carrier';
  tray.userData.keep = true;
  tray.matrixAutoUpdate = false;
  blade.add(tray);

  // ── The board itself: KiCad's pictures on its two faces.
  const loader = new THREE.TextureLoader();
  const picture = (url) => {
    const texture = loader.load(url);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return texture;
  };
  const front = new THREE.MeshStandardMaterial({ map: picture(frontPicture), roughness: 0.5, metalness: 0.15 });
  const back = new THREE.MeshStandardMaterial({ map: picture(backPicture), roughness: 0.5, metalness: 0.15 });
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(CARRIER.thickness * MM, CARRIER.height * MM, CARRIER.width * MM),
    [front, back, carrier.edge, carrier.edge, carrier.edge, carrier.edge],
  );
  at(BOARD_BACK + CARRIER.thickness / 2, 0, BOARD_TOP - CARRIER.height / 2, board.position);
  board.name = 'carrier_board';
  board.userData.partId = 'carrier';
  board.userData.keep = true;
  blade.add(board);

  // ── Parts soldered on the front, each at the place the board file gives it.
  const lowPart = (part) => {
    const ref = part.ref;
    if (/^C\d/.test(ref)) return { height: 0.9, material: carrier.tan };
    if (/^DZ/.test(ref)) return { height: 1.1, material: carrier.body };
    if (/^D\d/.test(ref)) return { height: 2.2, material: carrier.body };
    if (/^F\d/.test(ref)) return { height: 0.6, material: carrier.cream };
    if (/^(LK|RS)/.test(ref)) return { height: 0.6, material: carrier.body };
    if (/^U2$/.test(ref)) return { height: 1.5, material: carrier.body };
    return { height: 1.1, material: carrier.body };
  };

  CARRIER.parts.forEach((part) => {
    const [left, right, top, bottom] = part.body || part.pins;
    const pins = part.pins || part.body;
    switch (part.kind) {
      case 'socket':
        // The carrier has a row for either width of ESP32-S3 board and only the matching one gets a
        // socket (project file, §6.19). J13, for rows 25.40 mm apart, stays bare here.
        if (part.ref === 'J13') break;
        box(left, right, top, bottom, 0, SOCKET, carrier.body, 'carrier');
        break;
      case 'pin_header':
        box(left, right, top, bottom, 0, 2.5, carrier.body, 'carrier');
        box(left + 0.1, right - 0.1, top, bottom, 2.5, 8.3, carrier.blue, 'carrier');
        break;
      case 'jst_ph_side':
        box(left, right, top, bottom, 0, 4.8, carrier.cream, 'carrier');
        break;
      case 'jst_xh_side':
        box(pins[0] - 2.45, pins[1] + 2.45, pins[2] - 2.3, pins[2] + 9.2, 0, 7.0, carrier.cream, 'carrier');
        break;
      case 'jst_ph_upright':
        box(left, right, top, bottom, 0, 6.0, carrier.cream, 'carrier');
        break;
      case 'jst_xh_upright':
        box(left, right, top, bottom, 0, 7.0, carrier.cream, 'carrier');
        break;
      case 'xt60':
        box(pins[0] - 1.3, pins[1] + 1.3, pins[2] - 1.7, pins[2] + 16.1, 0, 8.4, carrier.yellow, 'carrier');
        break;
      case 'blade_fuse': {
        // Two clips on the pads and a 3 A blade fuse (violet by its colour code) standing in them.
        const middle = (top + bottom) / 2;
        box(pins[0] - 2.6, pins[0] + 2.6, middle - 3.2, middle + 3.2, 0, 7, carrier.metal, 'carrier');
        box(pins[1] - 2.6, pins[1] + 2.6, middle - 3.2, middle + 3.2, 0, 7, carrier.metal, 'carrier');
        box((pins[0] + pins[1]) / 2 - 9.55, (pins[0] + pins[1]) / 2 + 9.55, middle - 2.6, middle + 2.6, 6, 18.5, carrier.violet, 'carrier');
        break;
      }
      case 'electrolytic':
        box(left, right, top, bottom, 0, 0.8, carrier.body, 'carrier');
        stud((left + right) / 2, (top + bottom) / 2, 3.15, 0.8, 7.7, carrier.metal, 'carrier', 20);
        break;
      case 'inductor':
        box(left, right, top, bottom, 0, 4.5, matt(0x3a3d41, 0.7), 'carrier');
        break;
      case 'test_point':
        stud((left + right) / 2, (top + bottom) / 2, 1.0, 0, 3.2, carrier.red, 'carrier', 10);
        break;
      case 'led':
        box(left, right, top, bottom, 0, 0.6, carrier.cream, 'carrier');
        break;
      case 'hole':
        // An M3 screw into the standoff of the tray.
        stud((left + right) / 2, (top + bottom) / 2, 2.8, 0, 2.2, carrier.metal, 'carrier', 12);
        break;
      default: {
        const { height, material } = lowPart(part);
        box(left, right, top, bottom, 0, height, material, 'carrier');
      }
    }
  });

  const pinsOf = (ref) => CARRIER.parts.find((part) => part.ref === ref).pins;

  // ── ESP32-S3 development board of the DevKitC-1 type (44 pins, two USB-C sockets), antenna upward.
  // Outline from Espressif's own drawing of the DevKitC-1 (V1.0, 12 Mar 2021): 62.74 × 25.40 mm, the
  // rows 22.86 mm apart, the first pins 1.40 mm from the upper end of the board and the last 8.00 mm
  // from the lower, the module's antenna 6.3 mm past the upper end. It therefore sits on J12 and
  // J13B, and its antenna ends 0.3 mm inside the top edge of the carrier. The board the team will buy
  // is not measured yet (project file, §5.6).
  {
    const id = 'esp32_s3';
    const pcb = matt(0x15171a, 0.5);
    const can = matt(0xc9ced2, 0.28, 0.9);
    const dark = matt(0x24272b, 0.5);
    const cream = matt(0xe7e0cc, 0.6);
    const rowA = pinsOf('J12');
    const rowB = pinsOf('J13B');
    const left = rowA[0] - 1.27;
    const right = rowB[0] + 1.27;
    const middle = (left + right) / 2;
    const top = rowA[2] - 1.4;
    const bottom = rowA[3] + 8.0;
    box(rowA[0] - 1.25, rowA[0] + 1.25, rowA[2] - 1.27, rowA[3] + 1.27, SOCKET, SEATED, dark, id);
    box(rowB[0] - 1.25, rowB[0] + 1.25, rowB[2] - 1.27, rowB[3] + 1.27, SOCKET, SEATED, dark, id);
    box(left, right, top, bottom, SEATED, SEATED + 1.6, pcb, id);
    // The radio module, 18 × 25.5 mm: its own small board with the antenna at the top, hanging over
    // the end of the board, and the shield can below it.
    box(middle - 9, middle + 9, top - 6.26, top + 19.24, SEATED + 1.6, SEATED + 2.4, dark, id);
    box(middle - 7.9, middle + 7.9, top + 0.34, top + 18.14, SEATED + 2.4, SEATED + 4.7, can, id);
    // Regulator, coloured light, USB bridge, the two buttons, and the two USB-C sockets at the lower end.
    box(left + 9.1, left + 17.4, top + 22.7, top + 29.2, SEATED + 1.6, SEATED + 3.3, dark, id);
    box(left + 6.2, left + 9.7, top + 30.4, top + 33.9, SEATED + 1.6, SEATED + 2.5, cream, id);
    box(left + 11.9, left + 15.9, top + 39.0, top + 43.0, SEATED + 1.6, SEATED + 2.4, dark, id);
    box(left + 6.1, left + 9.9, top + 45.8, top + 48.8, SEATED + 1.6, SEATED + 3.2, can, id);
    box(left + 15.6, left + 19.3, top + 45.8, top + 48.8, SEATED + 1.6, SEATED + 3.2, can, id);
    box(left + 2.4, left + 9.9, bottom - 7.3, bottom + 0.6, SEATED + 1.6, SEATED + 4.8, can, id);
    box(left + 15.3, left + 22.9, bottom - 7.3, bottom + 0.6, SEATED + 1.6, SEATED + 4.8, can, id);
  }

  // ── NUCLEO-L432KC on J10 and J11, USB upward. Outline measured on the drawing of ST's manual
  // UM1956 (figure 5, to scale): 18.54 × 50.29 mm, the first pins 8.89 mm from the USB end, the last
  // 5.84 mm from the other end, the USB socket 1.1 mm past the edge. On this carrier the board ends
  // 1.6 mm inside the top edge.
  {
    const id = 'supervisor';
    const pcb = matt(0xe9ebe8, 0.55);
    const can = matt(0xc9ced2, 0.28, 0.9);
    const chip = matt(0x18191b, 0.5);
    const rowA = pinsOf('J10');
    const rowB = pinsOf('J11');
    const left = rowA[0] - 1.65;
    const right = rowB[0] + 1.65;
    const middle = (left + right) / 2;
    const top = rowA[2] - 8.89;
    const bottom = top + 50.29;
    box(rowA[0] - 1.25, rowA[0] + 1.25, rowA[2] - 1.27, rowA[3] + 1.27, SOCKET, SEATED, chip, id);
    box(rowB[0] - 1.25, rowB[0] + 1.25, rowB[2] - 1.27, rowB[3] + 1.27, SOCKET, SEATED, chip, id);
    box(left, right, top, bottom, SEATED, SEATED + 1.6, pcb, id);
    // The USB socket, a small chip, the processor, the crystal, and the reset button at the far end.
    box(middle - 4.0, middle + 4.0, top - 1.1, top + 4.5, SEATED + 1.6, SEATED + 4.2, can, id);
    box(middle - 2.5, middle + 2.5, top + 16.6, top + 20.6, SEATED + 1.6, SEATED + 3.2, chip, id);
    box(middle - 2.5, middle + 2.5, top + 28.9, top + 33.9, SEATED + 1.6, SEATED + 2.3, chip, id);
    box(middle - 3.2, middle, top + 40.6, top + 42.2, SEATED + 1.6, SEATED + 2.3, can, id);
    box(middle - 3.0, middle + 3.0, top + 46.5, top + 50.0, SEATED + 1.6, SEATED + 3.4, can, id);
  }

  // ── The five small modules, each standing on edge in its socket strip.
  function onEdge(ref, id, boardColour, tall, details) {
    const row = pinsOf(ref);
    const pcb = matt(boardColour, 0.55);
    const chip = matt(0x18191b, 0.5);
    const can = matt(0xc9ced2, 0.28, 0.9);
    const x = row[0];
    const top = row[2] - 1.5;
    const bottom = row[3] + 1.5;
    box(x - 1.25, x + 1.25, row[2] - 1.27, row[3] + 1.27, SOCKET, SEATED, chip, id);
    box(x + 1.25, x + 2.85, top, bottom, SOCKET + 1, SOCKET + 1 + tall, pcb, id);
    details({ face: x + 2.85, top, bottom, low: SOCKET + 1, chip, can, id });
  }
  onEdge('J15', 'gnss', 0x1f4f9c, 16, ({ face, top, bottom, low, can, id }) => {
    box(face, face + 2.3, top + 1.6, bottom - 1.6, low + 4, low + 14, can, id);
  });
  onEdge('J16', 'imu', 0x1f4f9c, 16, ({ face, top, bottom, low, chip, id }) => {
    const middle = (top + bottom) / 2;
    box(face, face + 0.9, middle - 2, middle + 2, low + 7, low + 11, chip, id);
  });
  onEdge('J14', 'lora', 0x1d5c3a, 17, ({ face, top, bottom, low, can, id }) => {
    box(face, face + 2.6, top + 3, bottom - 8, low + 3.5, low + 15, can, id);
    box(face, face + 1.6, bottom - 6, bottom - 3, low + 11, low + 14, can, id);
  });
  onEdge('XB', 'carrier', 0x4b2c7d, 14, ({ face, top, bottom, low, chip, id }) => {
    const middle = (top + bottom) / 2;
    box(face, face + 1.0, middle - 1.6, middle + 1.6, low + 3, low + 6.2, chip, id);
    box(face, face + 0.6, middle - 3.2, middle + 3.2, low + 8.5, low + 11.7, chip, id);
  });
  onEdge('XA', 'carrier', 0x4b2c7d, 14, ({ face, top, bottom, low, chip, id }) => {
    const middle = (top + bottom) / 2;
    box(face - 1.6 - 1.0, face - 1.6, middle - 1.6, middle + 1.6, low + 3, low + 6.2, chip, id);
    box(face - 1.6 - 0.6, face - 1.6, middle - 3.2, middle + 3.2, low + 8.5, low + 11.7, chip, id);
  });

  const parts = new THREE.Group();
  parts.name = 'carrier_parts';
  boxes.forEach((mesh) => parts.add(mesh));
  blade.add(parts);
  consolidate(parts);

  return blade;
}
