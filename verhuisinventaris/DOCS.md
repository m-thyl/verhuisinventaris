# Verhuisinventaris gebruiken

Kies **Starten** en daarna **Open webinterface**. Je kunt de inventaris ook via **Tonen in zijbalk** openen. De app is direct klaar voor gebruik.

## Dozen inpakken

- Kies **Doos toevoegen**. De eerste doos krijgt nummer 1. Elke volgende doos krijgt een hoger nummer. Het nummer blijft bij de doos als je items of de indeling wijzigt.
- Typ de naam van een item en druk op **Enter** of **Toevoegen**. Herhaal dit voor ieder volgend item. Met **Wijzig** naast een item kun je de naam corrigeren of het item verwijderen.
- Een lege doos kun je verwijderen. Haar nummer blijft gereserveerd, ook na een herstart.

## Ruimtes en categorieën

Via **Indeling** in de bovenbalk maak je ruimtes en categorieën aan. De namen zijn vrij te kiezen, bijvoorbeeld *Woonkamer* als ruimte of *Textiel* als categorie. Bij elke naam staat aan hoeveel dozen hij gekoppeld is.

Open een doos en kies **Indeling wijzigen**. Vink alle toepasselijke namen aan. Je mag beide groepen leeg laten. Je kunt in dit scherm ook een nieuwe naam typen en meteen **Koppelen**. Door een vinkje uit te zetten haal je die koppeling weg. Wijzigingen worden direct opgeslagen.

Via **Wijzig** in het indelingsoverzicht pas je een naam aan in alle gekoppelde dozen. Een ongebruikte ruimte of categorie kun je daar ook verwijderen.

## Spullen terugvinden

Typ bij **Zoek een item** de hele naam of een deel ervan. Hoofdletters en accenten maken geen verschil. Bij ieder gevonden doosnummer zie je de overeenkomende items. Komt een item in meerdere dozen voor, dan zie je al die dozen.

Selecteer desgewenst een ruimte, een categorie of beide. Met beide filters zie je de dozen die aan beide keuzes voldoen. De zoekbalk werkt ook binnen die selectie. **Wis zoekopdracht en filters** brengt het volledige overzicht terug.

## Opslag en back-ups

Items, doosnummers en koppelingen worden opgeslagen in SQLite op `/data/verhuisinventaris.sqlite`, in de privéopslag van deze app. Herstarten en bijwerken behouden de gegevens. Selecteer de app bij je Home Assistant-back-up. De Supervisor stopt de app kort tijdens die back-up, zodat de database consistent wordt gekopieerd. Om je inventaris terug te zetten, herstel je de app uit die back-up.

## Doel, breekbaar en primair

Open een doos en kies één doel uit **Verkopen**, **Verhuizen**, **Weggeven**, **Weggooien** of **Twijfel**. Nieuwe en bestaande dozen beginnen met **Twijfel**. Vink **Breekbaar** en **Primair** onafhankelijk aan. Primair duidt dozen aan die je als eerste wilt uitpakken. In het dozenoverzicht kun je op elk kenmerk filteren.

Bij de eerste update neemt de app bestaande categoriekoppelingen met de naam *Breekbaar* over als vinkje **Breekbaar**. *Primair* en *Eerst openen* worden overgenomen als **Primair**. Je oorspronkelijke categorieën blijven beschikbaar. Daarna beheer je de vinkjes apart.

## Printen of offline meenemen

Kies op **Dozen** de knop **Volledige inventaris (PDF)**. De PDF bevat alle dozen op nummer, hun doel, aangevinkte kenmerken, gekoppelde ruimtes, categorieën en alle items. Zoekopdrachten en filters op het scherm hebben geen invloed op de PDF.

Op de iPhone kun je in Safari via **Deel → Druk af** printen of via **Deel → Bewaar in Bestanden → Op mijn iPhone** een offline exemplaar bewaren. Sla de PDF op terwijl je nog toegang tot Home Assistant hebt. Maak na wijzigingen een nieuwe PDF als je een actueel exemplaar wilt.

## Update vanaf iPhone installeren

1. Bewaar het pakket in de app Bestanden, tik op de ZIP en open de uitgepakte map.
2. Open in Safari de GitHub-repository die al aan Home Assistant is gekoppeld. Ga naar de map `verhuisinventaris/web` en kies **Add file → Upload files → choose your files**. Selecteer in Bestanden de drie bestanden uit de gelijknamige map van de update en kies **Commit changes** op de standaardbranch.
3. Ga op GitHub één niveau terug naar `verhuisinventaris`. Upload uit de gelijknamige map van het pakket deze zeven bestanden samen: `CHANGELOG.md`, `DOCS.md`, `Dockerfile`, `config.yaml`, `inventory.mjs`, `print_inventory.py` en `server.mjs`. Bevestig met **Commit changes** op dezelfde branch.
4. Open in Home Assistant **Instellingen → Apps → App installeren → ⋮ → Controleren op updates**. Open vervolgens de bestaande app **Verhuisinventaris** en kies **Bijwerken** voor versie **1.1.0**. Je inventaris staat lokaal in de gegevensmap van de installatie.
