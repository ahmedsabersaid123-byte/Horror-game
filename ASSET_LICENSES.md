# 3D environment asset register

The first environment blockout uses downloaded GLB models only. No house, room, furniture, wall, floor, stair, or prop geometry is procedurally generated in the game code.

All three assets below are published by Mint under CC0 1.0 Universal. The GLB files are downloaded during the Android build and bundled locally in the APK, so the game does not need a live asset CDN connection.

| In-game file | Source model | Format | License |
|---|---|---|---|
| `cutaway-house-interior.glb` | [Cutaway House Interior](https://mint.gg/free-3d-models/cutaway-house-interior) | GLB, embedded textures, 19,906 triangles | CC0 1.0 |
| `abandoned-mansion.glb` | [Abandoned Mansion](https://mint.gg/free-3d-models/abandoned-mansion) | GLB, embedded textures, 19,412 triangles | CC0 1.0 |
| `abandoned-room-interior.glb` | [Abandoned Room Interior](https://mint.gg/free-3d-models/abandoned-room-interior) | GLB, embedded textures, 18,908 triangles | CC0 1.0 |

CC0 1.0 deed: https://creativecommons.org/publicdomain/zero/1.0/

These are the initial environment reference assets. They are not represented as a finished custom multi-floor game level; the next environment pass must assemble and validate a coherent walkable mansion from properly scaled modular assets, with collision and interior/exterior continuity.
