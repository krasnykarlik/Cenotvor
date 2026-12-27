import { useState, useEffect, useMemo, useRef } from 'react';
import { createClient } from '@supabase/supabase-js';
import { formatHandoverNumber, getLastHandoverSequence, parseHandoverNumber, type HandoverProtocol } from '../lib/handover';

import { appStorage, demoHandovers, demoOffers, loadDemoList, localPreviewMode, prototypeMode } from '../lib/demo';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = createClient(
  localPreviewMode ? 'http://127.0.0.1:54321' : supabaseUrl || '',
  localPreviewMode ? 'local-preview-key' : supabaseAnonKey || '',
  localPreviewMode ? { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } } : undefined
);

const previewUser = {
  id: 'local-preview-user',
  email: prototypeMode ? 'ukazka@example.invalid' : 'preview@localhost',
  user_metadata: { full_name: prototypeMode ? 'Ukázkový uživatel' : 'Místní náhled' }
};

export function useSupabase() {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [offers, setOffers] = useState<any[]>(() => localPreviewMode ? loadDemoList('offers', demoOffers) : []);
  const [offerCreationTimes, setOfferCreationTimes] = useState(() => new Map<string, number>());
  const [legacyHandoverProtocols, setLegacyHandoverProtocols] = useState<HandoverProtocol[]>([]);
  const [storedHandoverProtocols, setStoredHandoverProtocols] = useState<HandoverProtocol[]>(() => localPreviewMode ? loadDemoList('protocols', demoHandovers) : []);
  const [handoverReadStatus, setHandoverReadStatus] = useState<'loading' | 'ready' | 'error'>(localPreviewMode ? 'ready' : 'loading');
  const handoverProtocols = useMemo(() => {
    const protocolsById = new Map<string, HandoverProtocol>(legacyHandoverProtocols.map(protocol => [protocol.id, protocol]));
    for (const protocol of storedHandoverProtocols) {
      const createdAt = protocol.createdAt || protocolsById.get(protocol.id)?.createdAt;
      protocolsById.set(protocol.id, { ...protocol, createdAt });
    }
    return [...protocolsById.values()];
  }, [legacyHandoverProtocols, storedHandoverProtocols]);
  const currentUserId = useRef<string | null>(null);
  const handoverMutationVersion = useRef(0);
  const [userSettings, setUserSettings] = useState<any>(null);
  const [globalSettings, setGlobalSettings] = useState<any>(null);

  useEffect(() => {
    if (localPreviewMode) {
      setUser(previewUser);
      setLoading(false);
      return;
    }
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const userId: string | null = user?.id ?? null;
  useEffect(() => {
    if (localPreviewMode) return;
    currentUserId.current = userId;
    setOffers([]);
    setOfferCreationTimes(new Map());
    setLegacyHandoverProtocols([]);
    setStoredHandoverProtocols([]);
    setHandoverReadStatus('loading');
    if (userId) {
      void fetchOffers(userId);
      void fetchHandoverProtocols(userId);
    }
    return () => { currentUserId.current = null; };
  }, [userId]);

  useEffect(() => {
    if (localPreviewMode) appStorage.setItem('offers', JSON.stringify(offers));
  }, [offers]);

  useEffect(() => {
    if (localPreviewMode) appStorage.setItem('protocols', JSON.stringify(storedHandoverProtocols));
  }, [storedHandoverProtocols]);

  const fetchOffers = async (ownerId: string) => {
    const { data, error } = await supabase
      .from('offers')
      .select('*')
      .order('created_at', { ascending: false });

    if (currentUserId.current !== ownerId) return;
      
    if (error) {
      console.error("Chyba při stahování nabídek:", error);
    }
    
    if (!error && data) {
      const loadedOffers = [];
      const creationTimes = new Map<string, number>();
      const protocolsById = new Map<string, HandoverProtocol>();
      for (const row of data) {
        const offer = row.full_data;
        if (!offer || offer.kind === 'HANDOVER_PROTOCOL') continue;
        loadedOffers.push(offer);
        const creationTime = Date.parse(row.created_at);
        if (Number.isFinite(creationTime)) creationTimes.set(offer.id, creationTime);
        if (Array.isArray(offer.handoverProtocols)) {
          for (const protocol of offer.handoverProtocols) {
            protocolsById.set(protocol.id, { ...protocol, sourceOfferId: protocol.sourceOfferId || offer.id });
          }
        }
      }
      for (const row of data) {
        if (row.full_data?.kind !== 'HANDOVER_PROTOCOL') continue;
        // Earlier deletions left an ID-only marker, with no saved protocol to restore.
        if (row.status === 'DELETED' && typeof row.full_data.number !== 'string') {
          protocolsById.delete(row.id);
          continue;
        }
        const { kind: _kind, ...protocol } = row.full_data;
        const legacy = protocolsById.get(row.id);
        protocolsById.set(row.id, {
          ...legacy,
          ...protocol,
          createdAt: protocol.createdAt || row.created_at || legacy?.createdAt,
          deletedAt: row.status === 'DELETED' ? protocol.deletedAt || row.updated_at : undefined
        });
      }
      setOffers(loadedOffers);
      setOfferCreationTimes(creationTimes);
      setLegacyHandoverProtocols([...protocolsById.values()]);
    }
  };

  const fetchHandoverProtocols = async (ownerId: string) => {
    const mutationVersion = handoverMutationVersion.current;
    const { data, error } = await supabase.from('handover_protocols').select('full_data').eq('user_id', ownerId);
    if (currentUserId.current !== ownerId) return;
    if (error) {
      console.error('Chyba při stahování protokolů:', error);
      setHandoverReadStatus('error');
      return;
    }
    if (mutationVersion === handoverMutationVersion.current) {
      setStoredHandoverProtocols(data.map(row => row.full_data as HandoverProtocol));
    }
    setHandoverReadStatus('ready');
  };

  const signIn = async () => {
    if (localPreviewMode) return;
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + '/Cenotvor/' }
    });
  };

  const logOut = async () => {
    if (localPreviewMode) return;
    await supabase.auth.signOut();
  };

  const saveOffer = async (offer: any) => {
    if (!user) return;
    
    setOffers(prev => {
      const exists = prev.find(o => o.id === offer.id);
      const savedOffer = localPreviewMode
        ? { ...offer, createdAt: exists ? exists.createdAt : { seconds: Date.now() / 1000 } }
        : offer;
      if (exists) return prev.map(o => o.id === offer.id ? savedOffer : o);
      return [savedOffer, ...prev];
    });

    if (localPreviewMode) return;

    const { error } = await supabase.from('offers').upsert({
      id: offer.id,
      user_id: user.id,
      full_data: offer,
      status: offer.status,
      number: offer.number,
      title: offer.title,
      client_name: offer.client?.name || '',
      updated_at: new Date().toISOString()
    });

    if (error) {
      console.error("Kritická chyba DB:", error);
      alert("POZOR: Nabídka se neuložila do databáze! Chyba: " + error.message);
    } else {
      void fetchOffers(user.id);
    }
  };

  const saveHandoverProtocol = async (protocol: HandoverProtocol) => {
    if (!userId) throw new Error('Uživatel není přihlášen.');
    if (!localPreviewMode) {
      const { error } = await supabase.from('handover_protocols').upsert({
        id: protocol.id,
        user_id: userId,
        full_data: protocol,
        updated_at: new Date().toISOString()
      }, { onConflict: 'user_id,id' });
      if (error) throw error;
      if (currentUserId.current !== userId) return;
    }
    handoverMutationVersion.current += 1;
    setStoredHandoverProtocols(prev => {
      const exists = prev.some(item => item.id === protocol.id);
      return exists ? prev.map(item => item.id === protocol.id ? protocol : item) : [protocol, ...prev];
    });
  };

  const getSuggestedHandoverSequence = (year: number) => {
    const savedSequence = getLastHandoverSequence(handoverProtocols, year);
    const reservedSequence = localPreviewMode ? Number(appStorage.getItem(`handover-sequence-${year}`)) || 0 : 0;
    return Math.max(savedSequence, reservedSequence) + 1;
  };

  const reserveHandoverNumber = async (year: number) => {
    if (!userId) throw new Error('Uživatel není přihlášen.');
    if (localPreviewMode) {
      const sequence = getSuggestedHandoverSequence(year);
      appStorage.setItem(`handover-sequence-${year}`, String(sequence));
      return formatHandoverNumber(year, sequence);
    }

    const { data, error } = await supabase.rpc('reserve_handover_number', { p_year: year });
    if (error) throw error;
    if (!Number.isSafeInteger(data) || data < 1) throw new Error('Číslo protokolu se nepodařilo přidělit.');
    return formatHandoverNumber(year, data);
  };

  const purgeHandoverProtocol = async (protocol: HandoverProtocol) => {
    if (!userId || !protocol.deletedAt) throw new Error('Trvale lze smazat pouze protokol v koši.');
    if (localPreviewMode) {
      const number = parseHandoverNumber(protocol.number);
      if (number) {
        const key = `handover-sequence-${number.year}`;
        appStorage.setItem(key, String(Math.max(Number(appStorage.getItem(key)) || 0, number.sequence)));
      }
    } else {
      const { data, error } = await supabase.rpc('purge_handover_protocol', { p_id: protocol.id });
      if (error) throw error;
      if (!data) throw new Error('Protokol už v koši není.');
      if (currentUserId.current !== userId) return;
    }

    handoverMutationVersion.current += 1;
    setStoredHandoverProtocols(prev => prev.filter(item => item.id !== protocol.id));
    setLegacyHandoverProtocols(prev => prev.filter(item => item.id !== protocol.id));
    setOffers(prev => prev.map(offer => offer.handoverProtocols?.some((item: HandoverProtocol) => item.id === protocol.id)
      ? { ...offer, handoverProtocols: offer.handoverProtocols.filter((item: HandoverProtocol) => item.id !== protocol.id) }
      : offer));
  };

  const deleteOffer = async (id: string) => {
    if (!user) return;
    setOffers(prev => prev.filter(o => o.id !== id));
    if (localPreviewMode) return;
    await supabase.from('offers').delete().eq('id', id);
  };

  const softDeleteOffer = async (id: string) => {
    if (!user) return;
    const offerToUpdate = offers.find(o => o.id === id);
    if (offerToUpdate) {
      await saveOffer({ ...offerToUpdate, status: 'DELETED' });
    }
  };

  const saveSettings = async (settings: any) => {
    setUserSettings(settings);
  };

  return { 
    user, 
    loading, 
    signIn, 
    logOut, 
    offers, 
    offerCreationTimes,
    handoverProtocols,
    handoverReadStatus,
    saveOffer, 
    saveHandoverProtocol,
    suggestHandoverNumber: (year: number) => formatHandoverNumber(year, getSuggestedHandoverSequence(year)),
    reserveHandoverNumber,
    purgeHandoverProtocol,
    deleteOffer, 
    softDeleteOffer, 
    userSettings, 
    globalSettings, 
    saveSettings, 
    isAdmin: !!user 
  };
}
