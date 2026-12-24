'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ShieldCheck, MapPin, Trash2, CheckCircle2 } from 'lucide-react';
import { ALLERGEN_OPTIONS, CITIES, apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export default function ProfilePage() {
  const { user, refreshUser } = useAuth();
  const [name, setName] = useState('');
  const [diet, setDiet] = useState('veg');
  const [city, setCity] = useState('Bengaluru');
  const [budget, setBudget] = useState(500);
  const [allergens, setAllergens] = useState<string[]>([]);
  const [languagePref, setLanguagePref] = useState('en');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrLine, setAddrLine] = useState('');
  const [addrCity, setAddrCity] = useState('Bengaluru');

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setDiet(user.profile.diet);
    setCity(user.profile.city);
    setAddrCity(user.profile.city);
    setBudget(user.profile.defaultBudget);
    setAllergens(user.profile.allergens);
    setLanguagePref(user.profile.languagePref ?? 'en');
  }, [user]);

  const toggleAllergen = (key: string) => {
    setAllergens((prev) => (prev.includes(key) ? prev.filter((a) => a !== key) : [...prev, key]));
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg(null);
    await apiFetch('/api/profile', {
      method: 'PUT',
      body: JSON.stringify({
        name,
        diet,
        city,
        defaultBudget: Number(budget),
        allergens,
        languagePref,
      }),
    });
    await refreshUser();
    setSavedMsg('Profile & safety guardrails updated!');
  };

  const addAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addrLine.trim()) return;
    await apiFetch('/api/addresses', {
      method: 'POST',
      body: JSON.stringify({ label: addrLabel, line1: addrLine, city: addrCity, isDefault: true }),
    });
    setAddrLine('');
    await refreshUser();
  };

  const deleteAddress = async (id: string) => {
    await apiFetch(`/api/addresses/${id}`, { method: 'DELETE' });
    await refreshUser();
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <Link href="/login" className="rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-bold text-white">Log in</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold text-stone-900">Profile &amp; Safety Preferences</h1>

      {savedMsg && (
        <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4" /> {savedMsg}
        </div>
      )}

      <form onSubmit={saveProfile} className="space-y-4 rounded-3xl border border-stone-200 bg-white p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-700">Name</label>
            <input value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-700">Default City</label>
            <select value={city} onChange={(e) => setCity(e.target.value)} className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm">
              {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-700">Dietary Policy</label>
            <select value={diet} onChange={(e) => setDiet(e.target.value)} className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm">
              <option value="veg">Vegetarian</option>
              <option value="jain">Jain (Strict)</option>
              <option value="eggetarian">Eggetarian</option>
              <option value="nonveg">Non-Vegetarian</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-700">Default Budget (₹)</label>
            <input type="number" min={50} value={budget} onChange={(e) => setBudget(Number(e.target.value))} className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm" />
          </div>
        </div>

        <div>
          <label className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-stone-700">
            <ShieldCheck className="h-4 w-4 text-emerald-600" /> Blocked Allergens (enforced in MCP + REST)
          </label>
          <div className="flex flex-wrap gap-2">
            {ALLERGEN_OPTIONS.map((a) => {
              const on = allergens.includes(a.key);
              return (
                <button
                  key={a.key}
                  type="button"
                  onClick={() => toggleAllergen(a.key)}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                    on ? 'border-red-500 bg-red-50 text-red-700' : 'border-stone-200 bg-stone-50 text-stone-600'
                  }`}
                >
                  {on ? `✕ ${a.label}` : a.label}
                </button>
              );
            })}
          </div>
        </div>

        <button type="submit" className="rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-orange-700">
          Save Safety Profile
        </button>
      </form>

      <div className="rounded-3xl border border-stone-200 bg-white p-6">
        <h2 className="flex items-center gap-2 font-bold text-stone-900">
          <MapPin className="h-4 w-4 text-orange-600" /> Saved Addresses
        </h2>
        <div className="mt-4 space-y-2">
          {user.addresses.map((a) => (
            <div key={a.id} className="flex items-center justify-between rounded-xl bg-stone-50 px-4 py-3 text-sm">
              <div>
                <span className="font-bold text-stone-800">{a.label}</span>
                <span className="ml-2 text-stone-600">{a.line1}, {a.city}</span>
                {a.isDefault && <span className="ml-2 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">DEFAULT</span>}
              </div>
              <button onClick={() => deleteAddress(a.id)} className="text-stone-400 hover:text-red-600">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
        <form onSubmit={addAddress} className="mt-4 flex flex-wrap gap-2">
          <input value={addrLabel} onChange={(e) => setAddrLabel(e.target.value)} placeholder="Label" className="w-24 rounded-xl border border-stone-300 px-3 py-2 text-xs" />
          <input value={addrLine} onChange={(e) => setAddrLine(e.target.value)} placeholder="Street address" className="min-w-[200px] flex-1 rounded-xl border border-stone-300 px-3 py-2 text-xs" />
          <select value={addrCity} onChange={(e) => setAddrCity(e.target.value)} className="rounded-xl border border-stone-300 px-3 py-2 text-xs">
            {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <button type="submit" className="rounded-xl bg-stone-900 px-4 py-2 text-xs font-bold text-white">Add</button>
        </form>
      </div>
    </div>
  );
}
