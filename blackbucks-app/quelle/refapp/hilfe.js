// Ref-App für alle: steht beim Bauen an der Stelle von teile/hilfe.js (siehe build.mjs). Keine Anmeldung, keine Datenbank.
export * from '../teile/basis.js';
export const S={page:'ref',view:'app'};
// Eigener Platz im Speicher: Liegt daneben die Vereins-App im gleichen Browser, bleiben die beiden Spiele getrennt.
export const REF={key:'ref-app',home:'rot',alle:true,fuss:'Ref-App der Blackbucks Uni Bern, Version '+VERSION};
