# Cenotvor

Aplikace pro tvorbu cenových nabídek a předávacích protokolů.

## Lokální spuštění

**Požadavky:** Node.js

1. Nainstalujte závislosti:
   `npm install`
2. Vytvořte `.env` (viz [.env.example](.env.example)) s hodnotami `VITE_SUPABASE_URL` a `VITE_SUPABASE_ANON_KEY`.
3. Spusťte aplikaci:
   `npm run dev`

## Nasazení předávacích protokolů

1. Poznamenejte si verzi, která právě běží na GitHub Pages, pro případ návratu.
2. Ve stávajícím projektu Supabase spusťte dosud nepoužité migrace v pořadí podle názvu. [První migrace](supabase/migrations/20261129171618_create_handover_protocols.sql) přidává úložiště protokolů. Pokud už je tabulka `handover_protocols` vytvořená, stačí [druhá migrace](supabase/migrations/20261129194331_number_and_purge_handover_protocols.sql) pro číslování a trvalé mazání. Bez ručního zadání aplikace přidělí číslo při prvním uložení nebo otevření tisku. Přidělená čísla už znovu nepoužívá.
3. Nastavte stávající `VITE_SUPABASE_URL` a veřejný klíč `VITE_SUPABASE_ANON_KEY`. Příkaz `npm run deploy` sestaví aktuální zdrojový kód a publikuje ho na GitHub Pages. Samostatný offline prototyp se sestavuje příkazem `npm run prototype`.
4. Po publikaci ověřte přihlášení, otevření dříve uložené nabídky a uložení a opětovné otevření protokolu. V náhledu otevřete tiskový dialog tlačítkem **Tisk**. V dialogu můžete zvolit tiskárnu nebo uložení do PDF.

Při návratu obnovte předchozí aplikaci na GitHub Pages. Tabulku `handover_protocols` ponechte v databázi, aby uložené protokoly byly znovu k dispozici po nasazení nové verze.
