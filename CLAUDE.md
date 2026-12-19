# DevBus rules
- UI must match design/screens/*.png exactly: spacing, sizes, colours, radii, alignment, copy.
- Colours only from theme/tokens.ts:
  pine #136F53 (primary, actions), pineDark #0D5440, saffron #F29F2E (live buses ONLY),
  sky #2F6FEB (you, your stop), ink #15201B (text), paper #F5F3EE (background), surface #FFFFFF,
  line #E3DFD6, muted #5B6660, soft #3E4943, signal #D6452F (delays, alerts), mint #E1EEE8, sand #FDF0DC.
- Fonts: Bricolage Grotesque (800) for big numbers, ETAs and headlines; Manrope for all UI text;
  Noto Sans Devanagari for Hindi.
- Motion (Reanimated): glide = buses move along the route between updates, never jump;
  pulse = 1.6 s scale+fade ring on anything live; tick = ETA digits roll; spring = sheets and cards
  (damping 18, stiffness 180); haptic on alert, share start and toggles.
- Respect Reduce Motion (AccessibilityInfo / useReducedMotion): no pulse, no glide, no count-down ticking.
- Every ETA shows whether it is live or scheduled and its confidence.
- Touch targets >= 44 px; every icon-only button has an accessibilityLabel; text contrast >= 4.5:1.
- No gradients, no emoji, no shadows heavier than a 1px border.
- Lists use FlashList. One feature per folder: features/<name>/ (screens, components, hooks, api).
- Never change a finished screen's look while adding behaviour.
- Architecture reference: docs/architecture.md.
