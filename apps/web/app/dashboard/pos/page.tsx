'use client';

import { useState, useEffect, JSX } from 'react';

interface Medicine {
  id: number;
  medicineName?: string;
  name?: string;
  price?: number | string;
}

interface Batch {
  id: number;
  medicineId?: number;
  medicine_id?: number;
  batchNumber?: string;
  batch_number?: string;
  currentQuantity?: number;
  current_quantity?: number;
  sellingPrice?: number | string;
  purchaseCost?: string;
  medicineName?: string;
  sku?: string;
}

interface CartItem {
  batchId: number;
  medicineId: number;
  medicineName: string;
  batchNumber: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  imageUrl: string;
}

interface ReceiptData {
  receiptNumber: string;
  items: CartItem[];
  total: number;
  subtotal: number;
  tax: number;
  method: string;
  date: string;
  cashierName: string;
}

export default function POSPage(): JSX.Element {
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [processing, setProcessing] = useState<boolean>(false);
  const [paymentMethod, setPaymentMethod] = useState<'Cash' | 'M-Pesa' | 'Card'>('M-Pesa');
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [cashierName, setCashierName] = useState<string>('Admin Cashier');

  useEffect(() => {
    const storedUser = typeof window !== 'undefined' ? localStorage.getItem('smartcare_user') : null;
    if (storedUser) {
      try {
        const userObj = JSON.parse(storedUser);
        if (userObj.name) setCashierName(userObj.name);
      } catch (e) {}
    }

    const fetchData = async () => {
      try {
        const [medRes, batchRes] = await Promise.all([
          fetch('https://smartcare-flame-seven.vercel.app/api/medicines', { 
            headers: { 'x-tenant-id': '1', 'x-branch-id': '1', 'x-terminal-id': '1' } 
          }),
          fetch('https://smartcare-flame-seven.vercel.app/api/inventory/batches', { 
            headers: { 'x-tenant-id': '1', 'x-branch-id': '1', 'x-terminal-id': '1' } 
          })
        ]);
        
        const medsJson = await medRes.json();
        const bthsJson = await batchRes.json();

        setMedicines(Array.isArray(medsJson) ? medsJson : medsJson.data || medsJson.medicines || []);
        setBatches(Array.isArray(bthsJson) ? bthsJson : bthsJson.data || bthsJson.batches || []);
      } catch (error) {
        console.error('Error fetching POS data:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  // Safe robust mapping for missing names
  const getMedicineName = (batch: Batch, safeMedicines: Medicine[]) => {
    const medId = batch.medicineId || batch.medicine_id;
    const med = safeMedicines.find(m => String(m.id) === String(medId));
    return batch.medicineName || med?.medicineName || med?.name || `Unnamed Medicine`;
  };

  const getPlaceholderImage = (name: string): string => `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=f1f5f9&color=64748b&size=200`;

  const addToCart = (batch: Batch) => {
    const medId = batch.medicineId || batch.medicine_id || 1;
    const batchNum = batch.batchNumber || batch.batch_number || 'N/A';
    const qty = batch.currentQuantity ?? batch.current_quantity ?? 0;
    
    if (qty <= 0) return;

    const safeMeds = Array.isArray(medicines) ? medicines : [];
    const medicine = safeMeds.find(m => String(m.id) === String(medId));
    const medName = getMedicineName(batch, safeMeds);
    const unitPrice = parseFloat((batch.sellingPrice ?? medicine?.price ?? 250).toString());

    const existing = cart.find(item => item.batchId === batch.id);
    const imgUrl = `/${encodeURIComponent(medName)}.jpg`; // Points to public directory

    if (existing) {
      if (existing.quantity >= qty) return;
      setCart(cart.map(item => 
        item.batchId === batch.id 
          ? { ...item, quantity: item.quantity + 1, subtotal: (item.quantity + 1) * unitPrice }
          : item
      ));
    } else {
      setCart([...cart, {
        batchId: batch.id,
        medicineId: Number(medId),
        medicineName: medName,
        batchNumber: batchNum,
        quantity: 1,
        unitPrice: unitPrice,
        subtotal: unitPrice,
        imageUrl: imgUrl
      }]);
    }
  };

  const removeFromCart = (batchId: number) => {
    setCart(cart.filter(item => item.batchId !== batchId));
  };

  const updateQuantity = (batchId: number, delta: number) => {
    setCart(cart.map(item => {
      if (item.batchId === batchId) {
        const newQty = item.quantity + delta;
        if (newQty <= 0) return null;
        return { ...item, quantity: newQty, subtotal: newQty * item.unitPrice };
      }
      return item;
    }).filter(Boolean) as CartItem[]);
  };

  const cartSubtotal = cart.reduce((sum, item) => sum + item.subtotal, 0);
  const cartTax = cartSubtotal * 0.16;
  const cartTotal = cartSubtotal + cartTax;

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    setProcessing(true);

    const receiptNum = `REC-${Date.now()}`;
    const payload = {
      receiptNumber: receiptNum,
      totalAmount: cartTotal,
      paymentMethod: paymentMethod.toLowerCase(),
      cashierName: cashierName,
      items: cart.map(item => ({
        medicineId: item.medicineId,
        batchId: item.batchId,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        subtotal: item.subtotal
      }))
    };

    try {
      const response = await fetch('https://smartcare-flame-seven.vercel.app/api/pos/sales', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': '1',
          'x-branch-id': '1',
          'x-terminal-id': '1'
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Checkout failed: ${errorText}`);
      }
      
      const now = new Date();
      setReceipt({
        receiptNumber: receiptNum,
        items: [...cart],
        total: cartTotal,
        subtotal: cartSubtotal,
        tax: cartTax,
        method: paymentMethod,
        date: `${now.toLocaleDateString('en-US', { year: 'numeric', month: '2-digit', day: '2-digit' })}, ${now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true })}`,
        cashierName: cashierName
      });
      
      setCart([]);
      setPaymentMethod('M-Pesa');
      
      setTimeout(() => {
        window.print();
      }, 300);

    } catch (error) {
      console.error('Checkout error:', error);
      alert('Checkout failed. Please check your backend connection.');
    } finally {
      setProcessing(false);
    }
  };

  const safeBatches = Array.isArray(batches) ? batches : [];
  const safeMedicines = Array.isArray(medicines) ? medicines : [];
  
  const availableBatches = safeBatches.filter(b => {
    const qty = b.currentQuantity ?? b.current_quantity ?? 0;
    if (qty <= 0) return false;
    if (!searchQuery) return true;
    
    const medName = getMedicineName(b, safeMedicines);
    const batchNum = b.batchNumber || b.batch_number || '';
    
    return medName.toLowerCase().includes(searchQuery.toLowerCase()) || 
           batchNum.toLowerCase().includes(searchQuery.toLowerCase());
  });

  return (
    <>
      <style jsx global>{`
        @media print {
          @page { margin: 0; size: auto; }
          body { background: white !important; }
        }
      `}</style>

      {/* Main Layout Container: Flows vertically on mobile, side-by-side locked height on desktop */}
      <div className="w-full min-h-screen lg:h-[calc(100vh-4rem)] flex flex-col lg:flex-row bg-white lg:overflow-hidden print:hidden">
        
        {/* Left Column: Search Bar & Product Grid */}
        <div className="flex-1 flex flex-col w-full border-r border-gray-200 lg:overflow-hidden order-1">
          
          <div className="p-4 sm:p-5 bg-white border-b border-gray-100 flex-shrink-0 z-10 sticky top-0 lg:relative">
            <div className="relative w-full max-w-2xl mx-auto lg:max-w-none lg:mx-0">
              <span className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none text-gray-400">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </span>
              <input
                type="text"
                placeholder="Search products by name or SKU..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-11 pr-4 py-3 bg-gray-50/80 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition-all shadow-sm"
              />
            </div>
          </div>

          <div className="p-4 sm:p-5 flex-1 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4 lg:overflow-y-auto bg-gray-50/30">
            {loading ? (
              <p className="col-span-full text-center text-gray-500 py-16 font-medium">Loading inventory catalog...</p>
            ) : availableBatches.length === 0 ? (
              <p className="col-span-full text-center text-gray-500 py-16 font-medium">No stock available matching your search.</p>
            ) : (
              availableBatches.map(batch => {
                const medName = getMedicineName(batch, safeMedicines);
                const qty = batch.currentQuantity ?? batch.current_quantity ?? 0;
                const medId = batch.medicineId || batch.medicine_id;
                const med = safeMedicines.find(m => String(m.id) === String(medId));
                const itemPrice = parseFloat((batch.sellingPrice ?? med?.price ?? 250).toString());
                const imgSrc = `/${encodeURIComponent(medName)}.jpg`;

                return (
                  <div key={batch.id} 
                    onClick={() => addToCart(batch)}
                    className="bg-white border border-gray-200 rounded-2xl p-3 sm:p-4 cursor-pointer hover:border-emerald-500 hover:shadow-lg transition-all flex flex-col group relative"
                  >
                    <div className="h-24 sm:h-28 w-full mb-3 flex items-center justify-center bg-gray-50 rounded-xl overflow-hidden group-hover:bg-emerald-50/30 transition-colors">
                      <img 
                        src={imgSrc} 
                        alt={medName} 
                        className="h-full w-full object-cover transition-transform group-hover:scale-105" 
                        onError={(e) => {
                          const target = e.target as HTMLImageElement;
                          if (!target.src.includes('ui-avatars.com')) {
                            target.src = getPlaceholderImage(medName);
                          }
                        }}
                      />
                    </div>
                    
                    <h3 className="font-bold text-gray-900 truncate text-[13px] sm:text-sm mb-1">{medName}</h3>
                    <p className="text-[11px] font-bold text-red-500 mb-3">Stock: {qty}</p>
                    
                    <div className="flex justify-between items-center mt-auto">
                      <span className="text-xs sm:text-sm font-black text-gray-900">KES {itemPrice.toFixed(2)}</span>
                      <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold text-sm group-hover:bg-emerald-500 group-hover:text-white transition-colors">
                        +
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Current Order & Checkout Panel */}
        <div className="w-full lg:w-[380px] xl:w-[420px] flex flex-col bg-white shadow-[-4px_0_15px_-3px_rgba(0,0,0,0.05)] z-20 flex-shrink-0 lg:overflow-hidden order-2">
          
          <div className="px-5 py-4 bg-[#0a2e1d] text-white flex items-center justify-between flex-shrink-0 sticky top-0 lg:relative z-10">
            <div className="flex items-center gap-2.5">
              <svg className="w-5 h-5 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
              <h2 className="text-[17px] font-bold tracking-tight">Current Order</h2>
            </div>
            <span className="px-2.5 py-0.5 bg-white/10 text-emerald-300 text-[11px] font-bold rounded-full uppercase tracking-wider">
              {cart.length} items
            </span>
          </div>
          
          <div className="flex-1 lg:overflow-y-auto p-4 space-y-3 min-h-[250px] lg:min-h-0 bg-gray-50/30">
            {cart.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6">
                <div className="w-16 h-16 rounded-full bg-white border border-gray-100 flex items-center justify-center mb-4 text-gray-300 shadow-sm">
                  <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
                  </svg>
                </div>
                <p className="text-[15px] font-bold text-gray-700">Cart is empty</p>
                <p className="text-[13px] text-gray-400 mt-1">Select products to add them to the order</p>
              </div>
            ) : cart.map(item => (
              <div key={item.batchId} className="flex gap-3 items-center p-3 bg-white border border-gray-100 rounded-xl shadow-sm">
                <img src={item.imageUrl} alt={item.medicineName} className="w-10 h-10 rounded-lg object-cover bg-gray-50 border border-gray-100 flex-shrink-0" 
                  onError={(e) => { 
                    const target = e.target as HTMLImageElement;
                    if (!target.src.includes('ui-avatars.com')) target.src = getPlaceholderImage(item.medicineName); 
                  }}
                />
                <div className="flex-1 min-w-0 pr-1">
                  <p className="font-bold text-gray-900 text-[13px] truncate">{item.medicineName}</p>
                  <p className="text-[11px] text-gray-500 mt-0.5">Batch: {item.batchNumber}</p>
                </div>
                
                <div className="flex flex-col items-end gap-1">
                  <span className="font-black text-gray-900 text-[13px]">KES {item.subtotal.toFixed(2)}</span>
                  <div className="flex items-center bg-gray-50 border border-gray-200 rounded-lg p-0.5">
                    <button onClick={() => updateQuantity(item.batchId, -1)} className="w-5 h-5 flex items-center justify-center font-bold text-gray-600 hover:bg-gray-200 rounded text-xs">-</button>
                    <span className="text-[11px] font-bold px-2">{item.quantity}</span>
                    <button onClick={() => updateQuantity(item.batchId, 1)} className="w-5 h-5 flex items-center justify-center font-bold text-gray-600 hover:bg-gray-200 rounded text-xs">+</button>
                  </div>
                </div>
                
                <button 
                  onClick={() => removeFromCart(item.batchId)} 
                  className="text-gray-400 hover:text-red-500 rounded-full w-6 h-6 flex items-center justify-center font-bold flex-shrink-0 transition-colors ml-1 text-lg"
                  title="Remove item"
                >
                  ×
                </button>
              </div>
            ))}
          </div>

          <div className="p-4 sm:p-5 bg-white border-t border-gray-200 flex-shrink-0 space-y-4">
            <div>
              <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2.5">Payment Method</label>
              <div className="grid grid-cols-3 gap-2">
                {(['Cash', 'M-Pesa', 'Card'] as const).map(method => (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setPaymentMethod(method)}
                    className={`py-2 text-[13px] font-bold rounded-xl border transition-all ${
                      paymentMethod === method 
                        ? 'bg-white border-emerald-500 text-emerald-700 shadow-sm' 
                        : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    {method}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-gray-100 text-[13px]">
              <div className="flex justify-between text-gray-500 font-medium">
                <span>Subtotal</span>
                <span className="text-gray-900 font-bold">KES {cartSubtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-gray-500 font-medium">
                <span>Tax (16%)</span>
                <span className="text-gray-900 font-bold">KES {cartTax.toFixed(2)}</span>
              </div>
            </div>

            <div className="flex justify-between items-center pt-2.5 border-t border-gray-200 text-xl font-black text-gray-900">
              <span>Total</span>
              <span className="text-emerald-600">KES {cartTotal.toFixed(2)}</span>
            </div>
            
            <button 
              onClick={handleCheckout}
              disabled={cart.length === 0 || processing}
              className="w-full bg-[#96e6a1] hover:bg-[#7bd988] text-white py-3.5 rounded-xl font-bold text-[15px] shadow-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
              </svg>
              {processing ? 'Processing...' : 'Complete Checkout'}
            </button>
          </div>
        </div>
      </div>

      {/* Printable Receipt Overlay */}
      {receipt && (
        <div className="hidden print:flex fixed inset-0 bg-white z-[9999] justify-center pt-12 text-[#0f172a] font-sans">
          <div className="w-full max-w-[700px] px-8">
            <div className="text-center mb-6">
              <h1 className="text-2xl font-black tracking-[0.2em] mb-2 uppercase">SMARTCARE PHARMACY</h1>
              <p className="text-[#475569] text-sm font-medium">123 Business Avenue, Nairobi</p>
              <p className="text-[#475569] text-sm font-medium mt-1">Tel: +254 795 707 823</p>
            </div>

            <div className="flex justify-between items-center py-3 border-y border-[#cbd5e1] border-dashed text-xs font-semibold mb-6">
              <div className="text-[#475569]">
                Order: <span className="text-[#0f172a] font-bold">{receipt.receiptNumber}</span>
              </div>
              <div className="text-[#475569]">
                Served By: <span className="text-[#0f172a] font-bold uppercase">{receipt.cashierName}</span>
              </div>
              <div className="text-[#475569]">{receipt.date}</div>
            </div>

            <div className="flex justify-between text-xs font-bold text-[#64748b] tracking-widest mb-3">
              <span>ITEM</span>
              <span>AMOUNT</span>
            </div>
            <div className="border-b border-[#e2e8f0] mb-4"></div>

            <div className="space-y-4 mb-6">
              {receipt.items.map((item, index) => (
                <div key={index} className="flex justify-between items-start">
                  <div>
                    <p className="font-bold text-[15px]">{item.medicineName}</p>
                    <p className="text-[#64748b] text-xs mt-0.5">
                      {item.quantity} x KES {item.unitPrice.toLocaleString('en-KE', { minimumFractionDigits: 0 })} (Batch: {item.batchNumber})
                    </p>
                  </div>
                  <div className="font-bold text-[15px]">
                    KES {item.subtotal.toLocaleString('en-KE', { minimumFractionDigits: 2 })}
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-[#cbd5e1] border-dashed pt-4 pb-4 space-y-2">
              <div className="flex justify-between text-sm text-[#475569] font-medium">
                <span>Subtotal</span>
                <span>KES {receipt.subtotal.toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </div>
              <div className="flex justify-between text-sm text-[#475569] font-medium">
                <span>Tax (16% VAT)</span>
                <span>KES {receipt.tax.toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </div>
            </div>

            <div className="border-t border-[#cbd5e1] border-dashed py-5 mb-4">
              <div className="flex justify-between items-center">
                <span className="font-black text-xl tracking-wide">TOTAL</span>
                <span className="font-black text-xl tracking-wide">KES {receipt.total.toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </div>
            </div>

            <div className="flex justify-between items-center text-sm pt-2 mb-12">
              <span className="font-bold text-[#64748b] tracking-wider uppercase">PAID VIA:</span>
              <span className="font-bold text-[#0f172a] tracking-wider uppercase">{receipt.method}</span>
            </div>

            <div className="text-center font-bold text-[#0f172a] text-sm pt-4 border-t border-gray-100">
              Thank you for your business! Please come again.
            </div>
          </div>
        </div>
      )}
    </>
  );
}