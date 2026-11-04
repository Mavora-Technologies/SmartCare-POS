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
  const [mobileTab, setMobileTab] = useState<'products' | 'cart'>('products');

  useEffect(() => {
    const storedUser = localStorage.getItem('smartcare_user');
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

  const getPlaceholderImage = (name: string): string => `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=f1f5f9&color=64748b&size=200`;

  const addToCart = (batch: Batch) => {
    const medId = batch.medicineId || batch.medicine_id || 1;
    const batchNum = batch.batchNumber || batch.batch_number || 'N/A';
    const qty = batch.currentQuantity ?? batch.current_quantity ?? 0;
    
    if (qty <= 0) return;

    const safeMeds = Array.isArray(medicines) ? medicines : [];
    const medicine = safeMeds.find(m => m.id === medId);
    const medName = batch.medicineName || medicine?.medicineName || medicine?.name || 'Pharmaceutical Item';
    const unitPrice = parseFloat((batch.sellingPrice ?? medicine?.price ?? 250).toString());

    const existing = cart.find(item => item.batchId === batch.id);
    const imgUrl = `/${encodeURIComponent(medName)}.jpg`;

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
        medicineId: medId as number,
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
    
    const medId = b.medicineId || b.medicine_id;
    const med = safeMedicines.find(m => m.id === medId);
    const medName = b.medicineName || med?.medicineName || med?.name || '';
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

      {/* Mobile Tab Toggle Bar (Visible only on smaller screens) */}
      <div className="lg:hidden flex bg-white border-b border-gray-200 p-2 gap-2 flex-shrink-0 print:hidden">
        <button
          onClick={() => setMobileTab('products')}
          className={`flex-1 py-2.5 rounded-xl font-bold text-sm transition-all ${
            mobileTab === 'products' ? 'bg-[#366498] text-white shadow' : 'bg-gray-100 text-gray-700'
          }`}
        >
          Browse Products ({availableBatches.length})
        </button>
        <button
          onClick={() => setMobileTab('cart')}
          className={`flex-1 py-2.5 rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2 ${
            mobileTab === 'cart' ? 'bg-[#0a2e1d] text-white shadow' : 'bg-gray-100 text-gray-700'
          }`}
        >
          <span>Current Order</span>
          <span className="px-2 py-0.5 bg-white/20 rounded-full text-xs">{cart.length}</span>
        </button>
      </div>

      {/* Main Container */}
      <div className="w-full h-[calc(100vh-5rem)] lg:h-[calc(100vh-5rem)] flex flex-col lg:flex-row bg-gray-50/50 overflow-hidden print:hidden">
        
        {/* Left Column: Products (Shown on desktop, or on mobile when 'products' tab is active) */}
        <div className={`flex-1 flex flex-col h-full overflow-hidden border-r border-gray-200 ${mobileTab === 'cart' ? 'hidden lg:flex' : 'flex'}`}>
          
          {/* Search Bar */}
          <div className="p-4 sm:p-5 bg-white border-b border-gray-200 flex-shrink-0">
            <div className="relative w-full">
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
                className="w-full pl-11 pr-4 py-3.5 bg-gray-50/80 border border-gray-200 rounded-2xl text-sm font-medium text-gray-900 focus:bg-white focus:ring-2 focus:ring-[#366498] focus:border-[#366498] outline-none transition-all shadow-sm"
              />
            </div>
          </div>

          {/* Product Cards Grid */}
          <div className="p-4 sm:p-6 overflow-y-auto flex-1 grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4">
            {loading ? (
              <p className="col-span-full text-center text-gray-500 py-16 font-medium">Loading inventory catalog...</p>
            ) : availableBatches.length === 0 ? (
              <p className="col-span-full text-center text-gray-500 py-16 font-medium">No stock available matching your search.</p>
            ) : (
              availableBatches.map(batch => {
                const medId = batch.medicineId || batch.medicine_id;
                const qty = batch.currentQuantity ?? batch.current_quantity ?? 0;
                const med = safeMedicines.find(m => m.id === medId);
                const medName = batch.medicineName || med?.medicineName || med?.name || 'Pharmaceutical Item';
                const imgSrc = `/${encodeURIComponent(medName)}.jpg`;
                const itemPrice = parseFloat((batch.sellingPrice ?? med?.price ?? 250).toString());

                return (
                  <div key={batch.id} 
                    onClick={() => addToCart(batch)}
                    className="bg-white border border-gray-200/80 rounded-2xl p-3 sm:p-4 cursor-pointer hover:border-[#366498] hover:shadow-xl transition-all flex flex-col group relative overflow-hidden"
                  >
                    {/* Fixed proper aspect ratio for product images */}
                    <div className="h-28 sm:h-36 w-full mb-3 flex items-center justify-center bg-gray-50 rounded-xl overflow-hidden border border-gray-100 group-hover:bg-blue-50/20 transition-colors flex-shrink-0">
                      <img 
                        src={imgSrc} 
                        alt={medName} 
                        className="h-full w-full object-cover rounded-lg transition-transform group-hover:scale-105" 
                        onError={(e) => {
                          const target = e.target as HTMLImageElement;
                          if (!target.src.includes('ui-avatars.com')) {
                            target.src = getPlaceholderImage(medName);
                          }
                        }}
                      />
                    </div>
                    
                    <h3 className="font-bold text-gray-900 truncate text-xs sm:text-sm mb-1" title={medName}>{medName}</h3>
                    <p className="text-[11px] sm:text-xs font-semibold text-red-500 mb-3">Stock: {qty}</p>
                    
                    <div className="flex justify-between items-center mt-auto pt-2 border-t border-gray-100">
                      <span className="text-xs sm:text-sm font-black text-gray-900">KES {itemPrice.toFixed(2)}</span>
                      <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold text-sm group-hover:bg-emerald-500 group-hover:text-white transition-colors">
                        +
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Current Order & Checkout Panel (Shown on desktop, or on mobile when 'cart' tab is active) */}
        <div className={`w-full lg:w-[420px] xl:w-[460px] flex flex-col h-full bg-white shadow-xl flex-shrink-0 z-10 ${mobileTab === 'products' ? 'hidden lg:flex' : 'flex'}`}>
          
          {/* Header */}
          <div className="px-6 py-4 bg-[#0a2e1d] text-white flex items-center justify-between flex-shrink-0">
            <div className="flex items-center gap-3">
              <svg className="w-6 h-6 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
              <h2 className="text-lg font-bold tracking-tight">Current Order</h2>
            </div>
            <span className="px-3 py-1 bg-white/10 text-emerald-300 text-xs font-bold rounded-full">
              {cart.length} items
            </span>
          </div>
          
          {/* Cart Items List */}
          <div className="flex-1 overflow-y-auto p-5 space-y-3">
            {cart.length === 0 ? (
              <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center p-6">
                <div className="w-20 h-20 rounded-full bg-gray-50 border border-gray-100 flex items-center justify-center mb-4 text-gray-300">
                  <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
                  </svg>
                </div>
                <p className="text-base font-bold text-gray-700">Cart is empty</p>
                <p className="text-xs text-gray-400 mt-1">Select products to add them to the order</p>
              </div>
            ) : cart.map(item => (
              <div key={item.batchId} className="flex gap-3 items-center p-3 bg-gray-50/60 border border-gray-100 rounded-2xl">
                <img src={item.imageUrl} alt={item.medicineName} className="w-12 h-12 rounded-xl object-cover bg-white border border-gray-100 flex-shrink-0 p-1" 
                  onError={(e) => { 
                    const target = e.target as HTMLImageElement;
                    if (!target.src.includes('ui-avatars.com')) target.src = getPlaceholderImage(item.medicineName); 
                  }}
                />
                <div className="flex-1 min-w-0 pr-1">
                  <p className="font-bold text-gray-900 text-sm truncate">{item.medicineName}</p>
                  <p className="text-xs text-gray-500">Batch: {item.batchNumber}</p>
                  <p className="text-xs font-semibold text-[#366498] mt-0.5">KES {item.unitPrice.toFixed(2)}</p>
                </div>
                
                <div className="flex flex-col items-end gap-1">
                  <span className="font-black text-gray-900 text-sm">KES {item.subtotal.toFixed(2)}</span>
                  <div className="flex items-center gap-1 bg-white border border-gray-200 rounded-lg p-0.5 shadow-sm">
                    <button onClick={() => updateQuantity(item.batchId, -1)} className="w-5 h-5 flex items-center justify-center font-bold text-gray-600 hover:bg-gray-100 rounded">-</button>
                    <span className="text-xs font-bold px-1.5">{item.quantity}</span>
                    <button onClick={() => updateQuantity(item.batchId, 1)} className="w-5 h-5 flex items-center justify-center font-bold text-gray-600 hover:bg-gray-100 rounded">+</button>
                  </div>
                </div>
                
                <button 
                  onClick={() => removeFromCart(item.batchId)} 
                  className="text-red-400 hover:text-red-600 hover:bg-red-50 rounded-full w-7 h-7 flex items-center justify-center font-bold flex-shrink-0 transition-colors ml-1"
                  title="Remove item"
                >
                  ×
                </button>
              </div>
            ))}
          </div>

          {/* Checkout & Totals */}
          <div className="p-5 bg-white border-t border-gray-200 flex-shrink-0 space-y-4">
            <div>
              <label className="block text-[11px] font-bold text-gray-400 uppercase tracking-wider mb-2">Payment Method</label>
              <div className="grid grid-cols-3 gap-2">
                {(['Cash', 'M-Pesa', 'Card'] as const).map(method => (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setPaymentMethod(method)}
                    className={`py-2.5 text-xs font-bold rounded-xl border transition-all flex flex-col items-center gap-1 ${
                      paymentMethod === method 
                        ? 'bg-white border-emerald-500 text-emerald-700 shadow-sm ring-2 ring-emerald-500/20' 
                        : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    <span>{method}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-gray-100 text-sm">
              <div className="flex justify-between text-gray-500 font-medium">
                <span>Subtotal</span>
                <span className="text-gray-900 font-semibold">KES {cartSubtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-gray-500 font-medium">
                <span>Tax (16%)</span>
                <span className="text-gray-900 font-semibold">KES {cartTax.toFixed(2)}</span>
              </div>
            </div>

            <div className="flex justify-between items-center pt-3 border-t border-gray-200 text-xl font-black text-gray-900">
              <span>Total</span>
              <span className="text-emerald-600">KES {cartTotal.toFixed(2)}</span>
            </div>
            
            <button 
              onClick={handleCheckout}
              disabled={cart.length === 0 || processing}
              className="w-full bg-[#52c484] hover:bg-[#46ac73] text-white py-4 rounded-2xl font-bold text-base shadow-lg hover:shadow-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
              </svg>
              {processing ? 'Processing Payment...' : 'Complete Checkout'}
            </button>
          </div>
        </div>
      </div>

      {/* Printable Receipt Modal / Overlay */}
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