# Verhuisinventaris voor Home Assistant

Nummer je verhuisdozen en vind ingepakte spullen terug. Je voegt items toe terwijl je de doos vult. Later zie je met één zoekopdracht in welke doos iets zit.

## Uploaden naar GitHub

1. Maak een lege, openbare GitHub-repository. Je kunt zelf een naam kiezen, bijvoorbeeld `verhuisinventaris`.
2. Pak het ZIP-bestand uit op je computer. Sleep `repository.yaml`, `README.md` en de volledige map `verhuisinventaris` samen naar **Upload files** in GitHub.
3. Kies **Commit changes**. Op de startpagina van de repository zie je nu direct `repository.yaml` naast de map `verhuisinventaris`.

Alle persoonlijke dozen, items, ruimtes en categorieën worden pas op je eigen Home Assistant aangemaakt.

## Installeren op Home Assistant OS

1. Kopieer de URL van de hoofdpagina van je GitHub-repository.
2. Open **Instellingen → Apps → App installeren**. Kies rechtsboven **⋮ → Repositories**, plak de URL en kies **Toevoegen**.
3. Open **Verhuisinventaris**, kies **Installeren** en wacht tot **Starten** verschijnt. Home Assistant bouwt de app bij deze stap voor jouw systeem.
4. Kies **Starten → Open webinterface**. Met **Tonen in zijbalk** open je de inventaris tijdens het inpakken rechtstreeks vanuit Home Assistant.

De map bevat de hele app voor **aarch64** en **amd64**. De installatie haalt het officiële Node 24-basisimage op. De rest van de app zit in deze repository. Na installatie werkt de inventaris lokaal.

## Je eerste doos

1. Kies **Doos toevoegen**. Schrijf het nummer van de geopende doos ook op de fysieke doos.
2. Typ een item en druk op **Enter** of **Toevoegen**. Het invoerveld is meteen klaar voor het volgende item.
3. Kies eventueel **Indeling wijzigen**. Vink één of meer ruimtes of categorieën aan, of typ een nieuwe naam en kies **Koppelen**. Via **Indeling** in de bovenbalk kun je namen vooraf aanmaken.
4. Typ op **Dozen** een deel van een itemnaam. Bij elke gevonden doos zie je de passende items. Je kunt de zoekterm combineren met een ruimte en een categorie.

De inventaris staat in de privéopslag van de app. Neem **Verhuisinventaris** op in je Home Assistant-back-ups om ook de inhoud en de doosnummering te kunnen herstellen.

[Handleiding van de app](verhuisinventaris/DOCS.md) · [Home Assistant-handleiding voor app-repositories](https://contributors.home-assistant.io/apps/guides/repository/)
