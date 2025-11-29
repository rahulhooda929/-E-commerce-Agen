import { CATALOG } from '../constants';
import { Product, Order, LineItem, FilterOptions } from '../types';

// In-memory storage for the session
let currentOrders: Order[] = [];

export const commerceService = {
  /**
   * Simulates a database query to list products with filtering.
   */
  listProducts: (filters: FilterOptions = {}): Product[] => {
    return CATALOG.filter(product => {
      let match = true;
      if (filters.category && product.category.toLowerCase() !== filters.category.toLowerCase()) {
        match = false;
      }
      if (filters.maxPrice && product.price > filters.maxPrice) {
        match = false;
      }
      if (filters.color && product.color?.toLowerCase() !== filters.color.toLowerCase()) {
        match = false;
      }
      return match;
    });
  },

  /**
   * Simulates creating an order in the backend.
   */
  createOrder: (items: { productId: string; quantity: number }[]): Order => {
    const lineItems: LineItem[] = [];
    let totalAmount = 0;
    const currency = "INR"; // Defaulting for this demo

    for (const item of items) {
      const product = CATALOG.find(p => p.id === item.productId);
      if (product) {
        const lineTotal = product.price * item.quantity;
        totalAmount += lineTotal;
        lineItems.push({
          productId: product.id,
          productName: product.name,
          quantity: item.quantity,
          unitPrice: product.price
        });
      }
    }

    const newOrder: Order = {
      id: `ORD-${Date.now().toString().slice(-6)}`,
      items: lineItems,
      totalAmount,
      currency,
      createdAt: new Date().toISOString(),
      status: 'confirmed'
    };

    currentOrders.push(newOrder);
    // Keep only the last 10 for memory safety in this demo
    if (currentOrders.length > 10) currentOrders.shift();
    
    return newOrder;
  },

  /**
   * Retrieves the most recently placed order.
   */
  getLastOrder: (): Order | null => {
    if (currentOrders.length === 0) return null;
    return currentOrders[currentOrders.length - 1];
  },

  /**
   * Helper to expose current orders to the UI (not used by LLM).
   */
  getAllOrders: (): Order[] => {
    return [...currentOrders];
  }
};
