import { decodeFrame, encodeFrame, validateFrame } from "./protocol.js";

export class MeshNetwork {
  constructor() {
    this.nodes = new Map();
    this.delivered = new Set();
  }

  join(node) {
    this.nodes.set(node.id, node);
  }

  broadcast(frame, sourceNodeId) {
    const bytes = encodeFrame(frame);
    const deliveryId = `${sourceNodeId}:${frame.requestId}:${frame.type}`;
    if (this.delivered.has(deliveryId)) {
      return [];
    }
    this.delivered.add(deliveryId);

    const deliveries = [];
    for (const [nodeId, node] of this.nodes) {
      if (nodeId !== sourceNodeId) {
        deliveries.push(node.receiveLoRa(decodeFrame(bytes), sourceNodeId));
      }
    }
    return deliveries;
  }
}

export class BleGateway {
  constructor(id, mesh, options = {}) {
    this.id = id;
    this.mesh = mesh;
    this.phoneHandler = options.phoneHandler ?? null;
    this.mesh.join(this);
  }

  attachPhone(handler) {
    this.phoneHandler = handler;
  }

  receiveLoRa(frame, sourceNodeId) {
    validateFrame(frame);
    if (this.phoneHandler) {
      this.phoneHandler(frame, "lora", sourceNodeId);
    }
    return { gatewayId: this.id, forwardedToPhone: Boolean(this.phoneHandler) };
  }

  sendPhoneFrame(frame) {
    validateFrame(frame);
    return this.mesh.broadcast(frame, this.id);
  }
}

