// Unit price sets per country. Prices are INDICATIVE starting points — always replace
// them with real quotes for your city. Every price can also be edited in the app.
//
// Want to add your country? Copy the "ID" block, translate the currency, fill in local
// unit prices (materials + labour, per unit) and note your source in `source`.
// See CONTRIBUTING.md → "Adding a country price set".
const PRICE_SETS = {
  ID: {
    country: "Indonesia",
    currency: "IDR",
    locale: "id-ID",
    source: "Indicative 2026 estimates for a mid-size Indonesian city (materials + labour). Not an official AHSP/HSPK list — verify locally.",
    prices: {
      site_clearing: 15000,       // m2
      setting_out: 25000,         // m2 (bouwplank / staking)
      excavation: 95000,          // m3
      sand_bed: 300000,           // m3
      stone_foundation: 1250000,  // m3
      footplate: 4200000,         // m3 reinforced concrete incl. rebar & formwork
      backfill: 60000,            // m3
      sloof: 4500000,             // m3
      column: 5500000,            // m3
      ring_beam: 5000000,         // m3
      slab: 4800000,              // m3
      stairs: 5500000,            // m3
      brick_wall: 165000,         // m2
      plaster: 95000,             // m2 plaster + skim coat
      paint: 35000,               // m2
      floor_tile: 210000,         // m2
      wall_tile: 250000,          // m2 (bathroom walls)
      ceiling: 170000,            // m2 gypsum on frame
      roof_frame: 220000,         // m2 light steel truss
      roof_cover: 130000,         // m2
      waterproofing: 180000,      // m2 (flat roof)
      door: 2500000,              // unit incl. frame & hardware
      window: 1600000,            // unit incl. frame & glass
      electrical_point: 450000,   // point
      panel: 3500000,             // lump sum
      bathroom_plumbing: 6500000, // unit (fixtures + pipes)
      kitchen_plumbing: 3000000,  // unit
      water_supply: 4000000,      // lump sum
      septic_tank: 7500000,       // unit
      cleaning: 10000             // m2
    },
    // Multipliers applied to finishing items for each quality level
    quality: { basic: 0.85, standard: 1, premium: 1.4 }
  }
};
