import React from 'react';
import { Order } from '../types';

interface OrderListProps {
  orders: Order[];
}

const OrderList: React.FC<OrderListProps> = ({ orders }) => {
  if (orders.length === 0) {
    return (
      <div className="text-center py-8 text-gray-400 bg-white rounded-lg border border-dashed border-gray-200">
        <p>No orders placed yet.</p>
        <p className="text-sm mt-1">Ask the assistant to buy something!</p>
      </div>
    );
  }

  // Show most recent first
  const displayOrders = [...orders].reverse();

  return (
    <div className="space-y-4">
      {displayOrders.map(order => (
        <div key={order.id} className="bg-white rounded-lg border border-green-100 p-4 shadow-sm relative overflow-hidden">
          <div className="absolute top-0 left-0 w-1 h-full bg-green-500"></div>
          <div className="flex justify-between items-start mb-2">
            <div>
              <span className="text-xs font-mono text-gray-500">{order.id}</span>
              <h4 className="font-semibold text-green-700">Order Confirmed</h4>
            </div>
            <span className="text-xs text-gray-400">
              {new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>
          
          <ul className="space-y-1 mb-3">
            {order.items.map((item, idx) => (
              <li key={idx} className="text-sm text-gray-700 flex justify-between">
                <span>{item.quantity}x {item.productName}</span>
                <span className="text-gray-500">{order.currency} {item.unitPrice ? item.unitPrice * item.quantity : 0}</span>
              </li>
            ))}
          </ul>
          
          <div className="border-t border-gray-100 pt-2 flex justify-between items-center">
            <span className="text-sm font-medium text-gray-600">Total</span>
            <span className="text-lg font-bold text-gray-900">{order.currency} {order.totalAmount}</span>
          </div>
        </div>
      ))}
    </div>
  );
};

export default OrderList;