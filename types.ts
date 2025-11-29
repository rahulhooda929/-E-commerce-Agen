export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  currency: string;
  category: string;
  color?: string;
  size?: string;
  image: string;
}

export interface LineItem {
  productId: string;
  quantity: number;
  productName?: string; // Denormalized for display convenience
  unitPrice?: number;
}

export interface Order {
  id: string;
  items: LineItem[];
  totalAmount: number;
  currency: string;
  createdAt: string;
  status: 'pending' | 'confirmed';
}

export interface FilterOptions {
  category?: string;
  maxPrice?: number;
  color?: string;
}

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';
