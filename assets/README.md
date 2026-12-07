# Assets — Chasse le Brodiro !

## Planches & fonds (originaux à conserver)

- `sprites/Brodiro principal.png` — sprites classiques
- `sprites/Brodiro spéciaux.png` — variantes
- `sprites/Brodiro aanimation.png` — frames d’animation
- `sprites/interface et boutons.png` — planche UI
- `sprites/menu pc.png` / `menu mobile.png` — fonds menu (copies `menu_pc.png` / `menu_mobile.png`)
- `sprites/décors marre pc.png` / `décors marre mobile.png` — décors gameplay (`decor_pc.png` / `decor_mobile.png`)

## UI découpée

Dossier `assets/ui/` (PNG transparents) :

- Boutons : `btn_green`, `btn_red`, `btn_wood`, `panel_gold`, `banner_green`
- Timer : `timer_frame`, `bar_gold`
- Récompenses : `trophy`, `medal_gold|silver|bronze`, `star_gold`
- Icônes : `icon_pause|play|sound_on|sound_off|home|restart|share|settings`

Relancer : `powershell -ExecutionPolicy Bypass -File tools\slice-ui.ps1`

## Sprites jeu

- `sprites/play/` — cutouts jouables
- `sprites/animations/{fly,run,hit}/` — frames animées
