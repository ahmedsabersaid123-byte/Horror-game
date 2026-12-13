# Modular house and character assets

## House parts
- Source pack: https://3dassets.dev/packs/cozy-home-interiors
- Manifest: https://3dassets.dev/api/v1/packs/cozy-home-interiors
- 129 separate GLB models, each downloaded to `public/assets/modular/<slug>.glb`.
- CC0 1.0 Universal. The pack includes individual wall modules, door and window wall sections, floor tiles, carpet, stair flight, rails, sofas, chairs, tables, kitchen pieces, bedroom/bathroom props and decorations.
- The build downloads each asset independently and assembles the playable two-level layout from individual instances; it does not use the all-in-one starter scene.

## Player character
- Casual Walker, https://tevy.dev/models/casual-walker
- Pinned model URL: https://tevy.dev/models/casual-walker/v1/lod0.glb
- 27,997 triangles, 56-bone humanoid rig, idle / walk / wave / look-around clips.
- CC0 1.0.

## Runtime
All GLB assets are bundled locally in the APK. The game does not fetch models from the internet while playing.

Scope note: the environment is a stylized modular game scene. The player has third-person touch movement, camera-look control, basic wall blocking, idle/walk animation switching and tap-to-open door pivots. This is the first playable exploration pass; detailed physics, fully accurate stair collision, and deeper room dressing still need device testing.
