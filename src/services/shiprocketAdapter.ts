/**
 * Shiprocket integration adapter placeholder.
 * Real courier assignment, AWB generation, pickup scheduling, and label URLs
 * will be wired through the PHP backend when Shiprocket credentials are configured.
 */

export interface ShiprocketShipmentResult {
  shiprocketOrderId: string;
  shiprocketShipmentId: string;
  courierName: string;
  awbNumber: string;
  labelUrl?: string;
  pickupStatus?: string;
}

export interface ShiprocketAdapter {
  readonly connected: boolean;
  readonly providerName: string;
  checkServiceability(pinCode: string, weightKg?: number, cod?: boolean): Promise<boolean>;
  createShipmentAndAwb(orderNumber: string, courierCompanyId?: string): Promise<ShiprocketShipmentResult>;
  schedulePickup(orderNumber: string): Promise<{ scheduled: boolean; status: string }>;
  fetchLabelUrl(orderNumber: string): Promise<string | null>;
}

export function hasRealAwb(awb?: string | null): boolean {
  const cleaned = (awb ?? '').trim();
  if (!cleaned) return false;
  const upper = cleaned.toUpperCase();
  if (
    upper === 'PENDING' ||
    upper === 'PENDING ASSIGNMENT' ||
    upper === 'N/A' ||
    upper === 'NA' ||
    upper === 'NONE' ||
    upper === '-' ||
    upper.startsWith('DEMO')
  ) {
    return false;
  }
  return true;
}

const NOT_CONNECTED_ERROR =
  'Shiprocket integration is not connected yet. Print manual 4x6 labels and packing slips in the meantime.';

export const shiprocketAdapter: ShiprocketAdapter = {
  connected: false,
  providerName: 'Shiprocket',
  async checkServiceability(): Promise<boolean> {
    throw new Error(NOT_CONNECTED_ERROR);
  },
  async createShipmentAndAwb(): Promise<ShiprocketShipmentResult> {
    throw new Error(NOT_CONNECTED_ERROR);
  },
  async schedulePickup(): Promise<{ scheduled: boolean; status: string }> {
    throw new Error(NOT_CONNECTED_ERROR);
  },
  async fetchLabelUrl(): Promise<string | null> {
    throw new Error(NOT_CONNECTED_ERROR);
  },
};
