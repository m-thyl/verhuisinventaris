# Verhuisinventaris gebruiken

Kies **Starten** en daarna **Open webinterface**. Je kunt de inventaris ook via **Tonen in zijbalk** openen. De app is direct klaar voor gebruik.

## Dozen inpakken

- Kies **Doos toevoegen**. De eerste doos krijgt nummer 1. Elke nieuwe doos krijgt het laagste vrije nummer. Het nummer blijft bij de doos als je items of de indeling wijzigt.
- Typ de naam van een item en druk op **Enter** of **Toevoegen**. Herhaal dit voor ieder volgend item. Met **Wijzig** naast een item kun je de naam corrigeren of het item verwijderen.
- Een lege doos kun je verwijderen. Haar nummer komt weer vrij.

## Ruimtes en categorieën

Via **Instellingen** in de bovenbalk maak je ruimtes en categorieën aan. De namen zijn vrij te kiezen, bijvoorbeeld *Woonkamer* als ruimte of *Textiel* als categorie. Bij elke naam staat aan hoeveel dozen hij gekoppeld is.

Open een doos en kies **Indeling wijzigen**. Vink alle toepasselijke namen aan. Je mag beide groepen leeg laten. Je kunt in dit scherm ook een nieuwe naam typen en meteen **Koppelen**. Door een vinkje uit te zetten haal je die koppeling weg. Wijzigingen worden direct opgeslagen.

Via **Wijzig** in het indelingsoverzicht pas je een naam aan in alle gekoppelde dozen. Een ongebruikte ruimte of categorie kun je daar ook verwijderen.

## Spullen terugvinden

Typ bij **Zoek een item** de hele naam of een deel ervan. Hoofdletters en accenten maken geen verschil. Bij ieder gevonden doosnummer zie je de overeenkomende items. Komt een item in meerdere dozen voor, dan zie je al die dozen.

Selecteer desgewenst een ruimte, een categorie of beide. Met beide filters zie je de dozen die aan beide keuzes voldoen. De zoekbalk werkt ook binnen die selectie. **Wis zoekopdracht en filters** brengt het volledige overzicht terug.

## Opslag en back-ups

Items, doosnummers en koppelingen worden opgeslagen in SQLite op `/data/verhuisinventaris.sqlite`, in de privéopslag van deze app. Herstarten en bijwerken behouden de gegevens. Selecteer de app bij je Home Assistant-back-up. De Supervisor stopt de app kort tijdens die back-up, zodat de database consistent wordt gekopieerd. Om je inventaris terug te zetten, herstel je de app uit die back-up.

## Doel, breekbaar en primair

Open een doos en kies één doel uit **Verkopen**, **Verhuizen**, **Weggeven**, **Weggooien** of **Twijfel**. Nieuwe dozen beginnen met **Twijfel** als dat doel bestaat, anders met het oudste beschikbare doel. Onder **Instellingen → Doel** kun je doelen toevoegen, hernoemen en ongebruikte doelen verwijderen. Er blijft minstens één doel beschikbaar. Vink **Breekbaar** en **Primair** onafhankelijk aan. Primair duidt dozen aan die je als eerste wilt uitpakken. In het dozenoverzicht kun je op elk kenmerk filteren.

Bij de eerste update neemt de app bestaande categoriekoppelingen met de naam *Breekbaar* over als vinkje **Breekbaar**. *Primair* en *Eerst openen* worden overgenomen als **Primair**. Je oorspronkelijke categorieën blijven beschikbaar. Daarna beheer je de vinkjes apart.

## Printen of offline meenemen

Kies **Overzicht opslaan (PDF)** voor de volledige inventaris, **Alle doosetiketten (PDF)** voor alle dozen op afzonderlijke vellen, of **Etiket van deze doos (PDF)** in een geopende doos. De app bewaart de bestanden in `/share/verhuisinventaris/` en vervangt een eerdere export met dezelfde naam. Via **Download PDF** kun je een kopie offline bewaren en vanuit Bestanden afdrukken.

## Containers, losse items en indicatoren

Maak onder **Instellingen → Containers** vrije namen aan, bijvoorbeeld *Rolkooi 1* of *Bestelbus*. Kies bij een doos één container of laat het veld op **Geen container** staan. De items in een doos reizen met de doos mee. Onder **Overzicht → Losse items** kun je ook een item rechtstreeks in een container plaatsen. Met **Wijzig** kun je het later verplaatsen, hernoemen of verwijderen.

Onder **Instellingen → Indicatoren** kun je vinkjes toevoegen, hernoemen en verwijderen. Verwijderen wist na bevestiging ook de betreffende vinkjes op dozen. De upgrade neemt bestaande vinkjes voor Breekbaar en Primair over.

Open een filter in **Overzicht** en vink een of meer waarden aan. Binnen een groep is één overeenkomst voldoende. Verschillende groepen moeten allemaal overeenkomen. Losse items zijn doorzoekbaar op naam en container. Doosgebonden filters tonen uitsluitend dozen. De volledige overzichts-PDF bevat ook alle losse items, gegroepeerd per container.

Kies **Overzicht → Containeroverzicht (PDF)** voor een laadlijst per container. Alleen het containerfilter bepaalt welke containers worden afgedrukt. Zonder selectie bevat de PDF alle containers, met ongekoppelde spullen apart. Elke container begint op een nieuw blad. De export staat in `/share/verhuisinventaris/containeroverzicht.pdf`.
