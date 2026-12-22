---
name: refonte-ecran
description: "Démarre la refonte d'un écran de CViP à partir du prototype validé : lecture, écarts, découpage en PR, puis attente de l'accord."
argument-hint: "[écran, ex. éditeur de version]"
disable-model-invocation: true
---

On démarre la refonte de l'ergonomie (CVIP-141) pour cet écran : $ARGUMENTS

Si aucun écran n'est indiqué, lis CVIP-141, dis ce qui est déjà livré et propose le prochain écran, puis attends ma réponse.

Avant de coder :

1. Lis ta mémoire sur la refonte, CVIP-141, les tickets qu'il cite pour cet écran, et les paragraphes du cahier des charges qui le concernent.
2. Lis `doc/maquettes/README.md`, ouvre le prototype validé `doc/maquettes/prototype/index.html` et lis le code de cet écran, avec ses fenêtres. Il fait foi pour l'apparence, les textes et le comportement ; le cahier des charges pour les règles métier.
3. Compare avec l'écran actuel et liste les écarts : interface, API, données. Signale ce qui est dessiné mais hors MVP.
4. Propose un découpage en petites PR et attends mon accord.

Le code du prototype sert de modèle, pas de source à copier : l'application est en Vue 3, TypeScript et SCSS.

À la fin, compare l'écran livré au prototype, sur ordinateur et sur téléphone, et dis-moi ce qui diffère.
