import React from 'react';
import { Product } from '../types';

interface ProductCardProps {
  product: Product;
}

const ProductCard: React.FC<ProductCardProps> = ({ product }) => {
  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-100 overflow-hidden flex flex-col hover:shadow-md transition-shadow">
      <div className="h-40 bg-gray-100 relative">
        <img 
          src={product.image} 
          alt={product.name}
          className="w-full h-full object-cover"
        />
        <div className="absolute top-2 right-2 bg-white/90 px-2 py-0.5 rounded text-xs font-semibold uppercase text-gray-600">
          {product.category}
        </div>
      </div>
      <div className="p-4 flex-1 flex flex-col">
        <h3 className="font-semibold text-gray-800 text-lg leading-tight mb-1">{product.name}</h3>
        <p className="text-gray-500 text-sm mb-3 line-clamp-2">{product.description}</p>
        
        <div className="mt-auto flex justify-between items-center">
          <span className="font-bold text-gray-900">
            {product.currency} {product.price}
          </span>
          {(product.color || product.size) && (
            <div className="flex gap-1 text-xs text-gray-500">
              {product.color && <span className="border px-1 rounded">{product.color}</span>}
              {product.size && <span className="border px-1 rounded">{product.size}</span>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProductCard;