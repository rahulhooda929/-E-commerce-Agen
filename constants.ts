import { Product } from './types';

export const CATALOG: Product[] = [
  {
    id: "mug-001",
    name: "Artisan Stoneware Mug",
    description: "Hand-thrown ceramic mug with a rustic finish.",
    price: 800,
    currency: "INR",
    category: "mug",
    color: "white",
    image: "https://picsum.photos/200/200?random=1"
  },
  {
    id: "mug-002",
    name: "Matte Black Coffee Mug",
    description: "Sleek, modern matte black finish. 12oz capacity.",
    price: 650,
    currency: "INR",
    category: "mug",
    color: "black",
    image: "https://picsum.photos/200/200?random=2"
  },
  {
    id: "hoodie-001",
    name: "Classic Cotton Hoodie",
    description: "Heavyweight cotton fleece, perfect for cold days.",
    price: 2500,
    currency: "INR",
    category: "apparel",
    color: "black",
    size: "M",
    image: "https://picsum.photos/200/200?random=3"
  },
  {
    id: "hoodie-002",
    name: "Zip-Up Tech Fleece",
    description: "Performance fabric with moisture wicking.",
    price: 3200,
    currency: "INR",
    category: "apparel",
    color: "navy",
    size: "L",
    image: "https://picsum.photos/200/200?random=4"
  },
  {
    id: "tshirt-001",
    name: "Vintage Logo Tee",
    description: "Soft washed cotton with a retro print.",
    price: 900,
    currency: "INR",
    category: "apparel",
    color: "grey",
    size: "L",
    image: "https://picsum.photos/200/200?random=5"
  },
  {
    id: "tshirt-002",
    name: "Essential White Tee",
    description: "Premium combed cotton, regular fit.",
    price: 750,
    currency: "INR",
    category: "apparel",
    color: "white",
    size: "M",
    image: "https://picsum.photos/200/200?random=6"
  }
];

export const SYSTEM_INSTRUCTION = `
You are a helpful, voice-driven shopping assistant adhering to a lite Agentic Commerce Protocol.
Your goal is to help users browse products and place orders using the provided tools.

User Flow:
1. Explore: User asks about products. You use 'listProducts' to find items. Summarize results clearly (Name, Price).
2. Selection: User identifies an item.
3. Order: User says "I'll take the mug" or "Buy the hoodie".
   - You MUST clarify details (size/color) if ambiguous, but the tool 'listProducts' helps you see what is available.
   - You MUST use 'createOrder' to place the order.
   - Do not hallucinate order confirmations. Only confirm after 'createOrder' returns successfully.

Tone: Professional, efficient, and friendly. Keep responses concise suitable for voice interaction.

Tools:
- listProducts(filters): Returns a list of available products.
- createOrder(items): Creates an order. 'items' is a list of {productId, quantity}.
- getLastOrder(): Returns details of the most recent order.

Always check the catalog availability before promising an item.
`;
