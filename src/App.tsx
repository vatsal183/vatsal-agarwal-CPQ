import React, { useState, useEffect } from 'react';
import { MaterialGrade, MaterialPrice, CustomerType, PaymentTerm, QuoteItem } from './types';
import { Calculator, Settings, Save, Plus, Trash2 } from 'lucide-react';

export default function App() {
  const [activeTab, setActiveTab] = useState<'calculator' | 'admin'>('calculator');
  
  const [grades, setGrades] = useState<MaterialGrade[]>([]);
  const [prices, setPrices] = useState<MaterialPrice[]>([]);
  const [customerTypes, setCustomerTypes] = useState<CustomerType[]>([]);
  const [paymentTerms, setPaymentTerms] = useState<PaymentTerm[]>([]);

  // Quote State
  const [customerName, setCustomerName] = useState('');
  const [selectedCustomerTypeId, setSelectedCustomerTypeId] = useState<number>(0);
  const [selectedPaymentTermId, setSelectedPaymentTermId] = useState<number>(0);
  const [items, setItems] = useState<QuoteItem[]>([]);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    const res = await fetch('/api/config');
    const data = await res.json();

    setGrades(data.grades);
    setPrices(data.prices);
    setCustomerTypes(data.customerTypes);
    setPaymentTerms(data.paymentTerms);

    if (data.customerTypes.length > 0) setSelectedCustomerTypeId(data.customerTypes[0].ID);
    if (data.paymentTerms.length > 0) setSelectedPaymentTermId(data.paymentTerms[0].ID);
  };

  const calculateItem = (item: QuoteItem, changedField?: keyof QuoteItem): QuoteItem => {
    const grade = grades.find(g => g.ID === item.GradeID);
    if (!grade) return item;

    // Calculate Weight per piece
    let weightPerPiece = 0;
    let crossSectionAreaMm2 = 0;

    if (item.Shape === 'Flat') {
      const volume = item.Length * item.Width * item.Thickness;
      weightPerPiece = volume * grade.DensityFactor;
      crossSectionAreaMm2 = item.Width * item.Thickness;
    } else {
      const radius = item.Diameter / 2;
      const volume = Math.PI * radius * radius * item.Length;
      weightPerPiece = volume * grade.DensityFactor;
      crossSectionAreaMm2 = Math.PI * radius * radius;
    }

    let isCutToSize = item.IsCutToSize;
    if (item.Length >= 1000) {
      isCutToSize = false;
    }

    const theoreticalWeight = weightPerPiece * item.Pieces;
    
    let billedWeight = item.BilledWeight;
    // Auto-update billed weight if we change dimensions, shape, grade, or pieces
    if (changedField !== 'BilledWeight') {
      billedWeight = theoreticalWeight;
    }

    const weightWarning = billedWeight < theoreticalWeight - 0.01;

    // Find Base Price
    let basePrice = 0;
    const exactPrice = prices.find(p => p.GradeID === item.GradeID && p.Process === item.Process);
    if (exactPrice) {
      basePrice = exactPrice.Price;
    }

    // Apply Multipliers (No Overlapping)
    const customerType = customerTypes.find(c => c.ID === selectedCustomerTypeId);
    const paymentTerm = paymentTerms.find(p => p.ID === selectedPaymentTermId);
    
    const custMult = customerType?.PriceMultiplier || 1;
    const payMult = paymentTerm?.PremiumMultiplier || 1;

    let finalMultiplier = Math.max(custMult, payMult);
    
    // Special case: Local Trader in Cash = Base Price (1.0)
    if (customerType?.TypeName.includes('Local Trader') && paymentTerm?.TermName === 'Cash') {
      finalMultiplier = 1.0;
    }

    let finalUnit = basePrice * finalMultiplier;
    
    // Round to nearest 5
    finalUnit = Math.round(finalUnit / 5) * 5;

    // Calculate Cutting Charge
    let cuttingCharge = 0;
    if (isCutToSize) {
      const areaSqInches = crossSectionAreaMm2 / 645.16;
      const chargePerPiece = areaSqInches * 5;
      cuttingCharge = chargePerPiece * item.Pieces;
      cuttingCharge = Math.round(cuttingCharge / 10) * 10; // Round to nearest 10
    }

    const totalPrice = Math.round((finalUnit * billedWeight) + cuttingCharge);

    return {
      ...item,
      IsCutToSize: isCutToSize,
      TheoreticalWeight: theoreticalWeight,
      BilledWeight: billedWeight,
      BasePrice: basePrice,
      FinalUnitPrice: finalUnit,
      CuttingCharge: cuttingCharge,
      TotalPrice: totalPrice,
      WeightWarning: weightWarning
    };
  };

  useEffect(() => {
    if (grades.length > 0 && prices.length > 0) {
      setItems(prevItems => prevItems.map(item => calculateItem(item, 'BilledWeight')));
    }
  }, [selectedCustomerTypeId, selectedPaymentTermId, grades, prices, customerTypes, paymentTerms]);

  const addItem = () => {
    if (grades.length === 0) return;
    const newItem: QuoteItem = {
      id: Math.random().toString(36).substr(2, 9),
      GradeID: grades[0].ID,
      Shape: 'Flat',
      Length: 100,
      Width: 100,
      Thickness: 10,
      Diameter: 10,
      Process: 'Forged',
      IsCutToSize: false,
      Pieces: 1,
      TheoreticalWeight: 0,
      BilledWeight: 0,
      BasePrice: 0,
      FinalUnitPrice: 0,
      CuttingCharge: 0,
      TotalPrice: 0
    };
    setItems([...items, calculateItem(newItem)]);
  };

  const updateItem = (id: string, field: keyof QuoteItem, value: any) => {
    setItems(prev => prev.map(item => {
      if (item.id === id) {
        const updated = { ...item, [field]: value };
        return calculateItem(updated, field);
      }
      return item;
    }));
  };

  const removeItem = (id: string) => {
    setItems(items.filter(i => i.id !== id));
  };

  const totalQuoteWeight = items.reduce((sum, item) => sum + item.BilledWeight, 0);
  const totalQuoteAmount = items.reduce((sum, item) => sum + item.TotalPrice, 0);

  const handleSaveQuote = async () => {
    if (items.length === 0) {
      alert("Please add at least one item.");
      return;
    }

    const hasWarnings = items.some(i => i.WeightWarning);
    if (hasWarnings) {
      const proceed = window.confirm("Some items have a billed weight less than their theoretical weight. Are you sure you want to save this quote?");
      if (!proceed) return;
    }

    await fetch('/api/quotes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        CustomerName: customerName,
        CustomerTypeID: selectedCustomerTypeId,
        PaymentTermID: selectedPaymentTermId,
        TotalWeight: totalQuoteWeight,
        TotalAmount: totalQuoteAmount,
        Status: 'Draft',
        Items: items
      })
    });
    alert('Quote saved successfully!');
    setItems([]);
    setCustomerName('');
  };

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 font-sans pb-20">
      <header className="bg-white border-b border-zinc-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-zinc-900 rounded-md flex items-center justify-center">
                <span className="text-white font-bold text-xl leading-none">S</span>
              </div>
              <h1 className="text-xl font-semibold tracking-tight">SteelCPQ</h1>
            </div>
            <nav className="flex space-x-4">
              <button
                onClick={() => setActiveTab('calculator')}
                className={`px-3 py-2 rounded-md text-sm font-medium flex items-center gap-2 transition-colors ${
                  activeTab === 'calculator' ? 'bg-zinc-100 text-zinc-900' : 'text-zinc-500 hover:text-zinc-900 hover:bg-zinc-50'
                }`}
              >
                <Calculator className="w-4 h-4" />
                Quote Calculator
              </button>
              <button
                onClick={() => setActiveTab('admin')}
                className={`px-3 py-2 rounded-md text-sm font-medium flex items-center gap-2 transition-colors ${
                  activeTab === 'admin' ? 'bg-zinc-100 text-zinc-900' : 'text-zinc-500 hover:text-zinc-900 hover:bg-zinc-50'
                }`}
              >
                <Settings className="w-4 h-4" />
                Admin Dashboard
              </button>
            </nav>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {activeTab === 'calculator' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Main Form Area */}
            <div className="lg:col-span-8 space-y-6">
              
              {/* Quote Details */}
              <div className="bg-white rounded-2xl shadow-sm border border-zinc-200 p-6">
                <h2 className="text-lg font-semibold mb-4">Quote Details</h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 mb-1">Customer Name</label>
                    <input 
                      type="text" 
                      value={customerName} 
                      onChange={e => setCustomerName(e.target.value)}
                      placeholder="Enter name"
                      className="w-full rounded-lg border-zinc-300 border px-3 py-2 text-sm focus:ring-2 focus:ring-zinc-900 focus:border-zinc-900 outline-none transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 mb-1">Customer Type</label>
                    <select 
                      value={selectedCustomerTypeId} 
                      onChange={e => setSelectedCustomerTypeId(Number(e.target.value))}
                      className="w-full rounded-lg border-zinc-300 border px-3 py-2 text-sm focus:ring-2 focus:ring-zinc-900 focus:border-zinc-900 outline-none transition-all bg-white"
                    >
                      {customerTypes.map(c => (
                        <option key={c.ID} value={c.ID}>{c.TypeName}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 mb-1">Payment Term</label>
                    <select 
                      value={selectedPaymentTermId} 
                      onChange={e => setSelectedPaymentTermId(Number(e.target.value))}
                      className="w-full rounded-lg border-zinc-300 border px-3 py-2 text-sm focus:ring-2 focus:ring-zinc-900 focus:border-zinc-900 outline-none transition-all bg-white"
                    >
                      {paymentTerms.map(p => (
                        <option key={p.ID} value={p.ID}>{p.TermName}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Items List */}
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <h2 className="text-lg font-semibold">Material Items</h2>
                  <button 
                    onClick={addItem}
                    className="bg-zinc-900 text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 hover:bg-zinc-800 transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    Add Item
                  </button>
                </div>

                {items.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-dashed border-zinc-300 p-12 text-center text-zinc-500">
                    No items added yet. Click "Add Item" to start.
                  </div>
                ) : (
                  items.map((item, index) => (
                    <div key={item.id} className="bg-white rounded-2xl shadow-sm border border-zinc-200 p-5 relative">
                      <button 
                        onClick={() => removeItem(item.id)}
                        className="absolute top-4 right-4 text-zinc-400 hover:text-red-500 transition-colors"
                      >
                        <Trash2 className="w-5 h-5" />
                      </button>
                      
                      <h3 className="font-medium text-zinc-900 mb-4">Item {index + 1}</h3>
                      
                      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
                        <div>
                          <label className="block text-xs font-medium text-zinc-500 mb-1">Grade</label>
                          <select 
                            value={item.GradeID} 
                            onChange={e => updateItem(item.id, 'GradeID', Number(e.target.value))}
                            className="w-full rounded-md border-zinc-300 border px-2 py-1.5 text-sm outline-none bg-white"
                          >
                            {grades.map(g => <option key={g.ID} value={g.ID}>{g.Name}</option>)}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-zinc-500 mb-1">Process</label>
                          <select 
                            value={item.Process} 
                            onChange={e => updateItem(item.id, 'Process', e.target.value)}
                            className="w-full rounded-md border-zinc-300 border px-2 py-1.5 text-sm outline-none bg-white"
                          >
                            <option value="Forged">Forged</option>
                            <option value="Rolled">Rolled</option>
                            <option value="Machined">Machined</option>
                          </select>
                        </div>
                        <div className="flex items-center pt-5">
                          <label className={`flex items-center gap-2 ${item.Length >= 1000 ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}>
                            <input 
                              type="checkbox" 
                              checked={item.IsCutToSize}
                              disabled={item.Length >= 1000}
                              onChange={e => updateItem(item.id, 'IsCutToSize', e.target.checked)}
                              className="rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900 disabled:bg-zinc-100"
                            />
                            <span className="text-sm font-medium text-zinc-700">Cut to Size</span>
                          </label>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-5 gap-4 mb-4">
                        <div>
                          <label className="block text-xs font-medium text-zinc-500 mb-1">Shape</label>
                          <select 
                            value={item.Shape} 
                            onChange={e => updateItem(item.id, 'Shape', e.target.value)}
                            className="w-full rounded-md border-zinc-300 border px-2 py-1.5 text-sm outline-none bg-white"
                          >
                            <option value="Flat">Flat</option>
                            <option value="Round">Round</option>
                          </select>
                        </div>
                        
                        {item.Shape === 'Flat' ? (
                          <>
                            <div>
                              <label className="block text-xs font-medium text-zinc-500 mb-1">Length (mm)</label>
                              <input type="number" value={item.Length} onChange={e => updateItem(item.id, 'Length', Number(e.target.value))} className="w-full rounded-md border-zinc-300 border px-2 py-1.5 text-sm outline-none" />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-zinc-500 mb-1">Width (mm)</label>
                              <input type="number" value={item.Width} onChange={e => updateItem(item.id, 'Width', Number(e.target.value))} className="w-full rounded-md border-zinc-300 border px-2 py-1.5 text-sm outline-none" />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-zinc-500 mb-1">Thickness (mm)</label>
                              <input type="number" value={item.Thickness} onChange={e => updateItem(item.id, 'Thickness', Number(e.target.value))} className="w-full rounded-md border-zinc-300 border px-2 py-1.5 text-sm outline-none" />
                            </div>
                          </>
                        ) : (
                          <>
                            <div>
                              <label className="block text-xs font-medium text-zinc-500 mb-1">Diameter (mm)</label>
                              <input type="number" value={item.Diameter} onChange={e => updateItem(item.id, 'Diameter', Number(e.target.value))} className="w-full rounded-md border-zinc-300 border px-2 py-1.5 text-sm outline-none" />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-zinc-500 mb-1">Length (mm)</label>
                              <input type="number" value={item.Length} onChange={e => updateItem(item.id, 'Length', Number(e.target.value))} className="w-full rounded-md border-zinc-300 border px-2 py-1.5 text-sm outline-none" />
                            </div>
                            <div className="hidden md:block"></div>
                          </>
                        )}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-4 border-t border-zinc-100">
                        <div>
                          <label className="block text-xs font-medium text-zinc-500 mb-1">Pieces</label>
                          <input 
                            type="number" 
                            value={item.Pieces} 
                            onChange={e => updateItem(item.id, 'Pieces', Number(e.target.value))} 
                            className="w-full rounded-md border-zinc-300 border px-2 py-1.5 text-sm outline-none" 
                            min="1"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-zinc-500 mb-1">Billed Weight (kg)</label>
                          <input 
                            type="number" 
                            value={item.BilledWeight} 
                            onChange={e => updateItem(item.id, 'BilledWeight', Number(e.target.value))} 
                            className={`w-full rounded-md border px-2 py-1.5 text-sm outline-none ${item.WeightWarning ? 'border-red-500 focus:ring-red-500' : 'border-zinc-300 focus:ring-zinc-900'}`} 
                            step="0.01"
                          />
                          {item.WeightWarning && (
                            <p className="text-[10px] text-red-500 mt-1 leading-tight">
                              ⚠️ Less than theoretical ({item.TheoreticalWeight.toFixed(2)}kg)
                            </p>
                          )}
                        </div>
                        <div className="col-span-2 flex justify-end items-end gap-4">
                          <div className="text-right">
                            <p className="text-xs text-zinc-500 mb-1">Unit Price</p>
                            <p className="font-mono font-medium">₹{item.FinalUnitPrice.toFixed(0)}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-xs text-zinc-500 mb-1">Cutting</p>
                            <p className="font-mono font-medium">₹{item.CuttingCharge.toFixed(0)}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-xs text-zinc-500 mb-1">Total</p>
                            <p className="font-mono font-bold text-emerald-600">₹{item.TotalPrice.toFixed(0)}</p>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Summary Sidebar */}
            <div className="lg:col-span-4">
              <div className="bg-zinc-900 text-white rounded-2xl shadow-xl p-6 sticky top-24">
                <h2 className="text-xl font-semibold mb-6">Quote Summary</h2>
                
                <div className="space-y-4 mb-8">
                  <div className="flex justify-between text-sm border-b border-zinc-800 pb-3">
                    <span className="text-zinc-400">Total Items</span>
                    <span className="font-mono">{items.length}</span>
                  </div>
                  <div className="flex justify-between text-sm border-b border-zinc-800 pb-3">
                    <span className="text-zinc-400">Total Weight</span>
                    <span className="font-mono">{totalQuoteWeight.toFixed(2)} kg</span>
                  </div>
                </div>

                <div className="bg-zinc-800/50 rounded-xl p-4 mb-6 border border-zinc-700/50">
                  <div className="flex justify-between items-center">
                    <span className="text-zinc-300 font-medium">Total Amount</span>
                    <span className="text-3xl font-mono font-bold text-white">₹{totalQuoteAmount.toFixed(0)}</span>
                  </div>
                </div>

                <button 
                  onClick={handleSaveQuote}
                  className="w-full bg-white text-zinc-900 hover:bg-zinc-100 font-semibold py-3 px-4 rounded-xl transition-colors flex items-center justify-center gap-2"
                >
                  <Save className="w-5 h-5" />
                  Save Quote
                </button>
              </div>
            </div>
          </div>
        ) : (
          <AdminDashboard 
            grades={grades} 
            prices={prices}
            customerTypes={customerTypes} 
            paymentTerms={paymentTerms} 
            onUpdate={fetchData} 
          />
        )}
      </main>
    </div>
  );
}

function AdminDashboard({ grades, prices, customerTypes, paymentTerms, onUpdate }: any) {
  const handleUpdate = async (endpoint: string, id: number, field: string, value: string) => {
    const numValue = parseFloat(value);
    if (isNaN(numValue)) return;

    await fetch(`/api/${endpoint}/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ [field]: numValue })
    });
    onUpdate();
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-2xl font-bold mb-1">Rules Engine Configuration</h2>
        <p className="text-zinc-500 text-sm mb-6">Manage base prices and waterfall multipliers.</p>
      </div>

      <div className="grid grid-cols-1 gap-8">
        {/* Material Prices */}
        <div className="bg-white rounded-2xl shadow-sm border border-zinc-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-zinc-200 bg-zinc-50">
            <h3 className="font-semibold">Material Base Prices</h3>
          </div>
          <div className="divide-y divide-zinc-100">
            {prices.map((p: any) => {
              const grade = grades.find((g: any) => g.ID === p.GradeID);
              return (
                <div key={p.ID} className="p-4 flex items-center justify-between hover:bg-zinc-50/50 transition-colors">
                  <div>
                    <p className="font-medium text-sm">{grade?.Name} - {p.Process}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-zinc-500">₹</span>
                    <input 
                      type="number" 
                      defaultValue={p.Price}
                      onBlur={(e) => handleUpdate('material-prices', p.ID, 'Price', e.target.value)}
                      className="w-24 text-right rounded-md border-zinc-300 border px-2 py-1 text-sm font-mono focus:ring-2 focus:ring-zinc-900 outline-none"
                    />
                    <span className="text-sm text-zinc-500">/kg</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {/* Customer Types */}
        <div className="bg-white rounded-2xl shadow-sm border border-zinc-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-zinc-200 bg-zinc-50">
            <h3 className="font-semibold">Customer Type Multipliers</h3>
          </div>
          <div className="divide-y divide-zinc-100">
            {customerTypes.map((c: any) => (
              <div key={c.ID} className="p-4 flex items-center justify-between hover:bg-zinc-50/50 transition-colors">
                <p className="font-medium text-sm">{c.TypeName}</p>
                <div className="flex items-center gap-2">
                  <input 
                    type="number" 
                    step="0.01"
                    defaultValue={c.PriceMultiplier}
                    onBlur={(e) => handleUpdate('customer-types', c.ID, 'PriceMultiplier', e.target.value)}
                    className="w-20 text-right rounded-md border-zinc-300 border px-2 py-1 text-sm font-mono focus:ring-2 focus:ring-zinc-900 outline-none"
                  />
                  <span className="text-sm text-zinc-500">x</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Payment Terms */}
        <div className="bg-white rounded-2xl shadow-sm border border-zinc-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-zinc-200 bg-zinc-50">
            <h3 className="font-semibold">Payment Term Premiums</h3>
          </div>
          <div className="divide-y divide-zinc-100">
            {paymentTerms.map((p: any) => (
              <div key={p.ID} className="p-4 flex items-center justify-between hover:bg-zinc-50/50 transition-colors">
                <p className="font-medium text-sm">{p.TermName}</p>
                <div className="flex items-center gap-2">
                  <input 
                    type="number" 
                    step="0.01"
                    defaultValue={p.PremiumMultiplier}
                    onBlur={(e) => handleUpdate('payment-terms', p.ID, 'PremiumMultiplier', e.target.value)}
                    className="w-20 text-right rounded-md border-zinc-300 border px-2 py-1 text-sm font-mono focus:ring-2 focus:ring-zinc-900 outline-none"
                  />
                  <span className="text-sm text-zinc-500">x</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
