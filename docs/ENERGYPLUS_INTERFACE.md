# EnergyPlus interface: design note

**Status: design note, not a contract.** This note says how solid's model will map to EnergyPlus when a later phase adds an export and a loads run. Phase 1 has no export and calls no EnergyPlus code. Nothing here fixes an API or a file layout. Where the note is unsure, it says so and lists the question.

Related notes and specs:

- [FLUID_INTERFACE.md](FLUID_INTERFACE.md): how the loads this note produces reach fluid (a sketch).
- [SPEC.md §8](../SPEC.md#8-open-questions-for-later-phases): the open questions for later phases. [SPEC R7.3](../SPEC.md) lists what this note covers.
- [PLAN.md §3.13](PLAN.md) (surfaces, partners, overlaps) and [§3.14](PLAN.md) (site and orientation): the model as built.

**EnergyPlus version.** Every object, field and key below was checked against the **EnergyPlus v24.1.0 IDD** (`idd/Energy+.idd.in`) and, where it says so, the 24.1 Input Output Reference. See [Sources](#5-sources). Field names are written as the IDD spells them.

**How to read "verified".** "IDD" means the name or key exists in the v24.1.0 IDD. "I/O Ref" means the 24.1 Input Output Reference says it. "Source" means the v24.1.0 source file says it. A statement with none of these is the author's design proposal, or a point still to be checked, and is marked.

---

## 1. Model mapping

### 1.1 What solid holds (the code on `main`)

Names below are the TypeScript names in `src/model/`.

| solid | Where | Meaning |
| --- | --- | --- |
| `Room` | `types.ts` | `id` (opaque, `crypto.randomUUID()` by default), `name` (free text, not required to be unique), `x`, `y` (south-west corner of the footprint, metres), `width` (along +x), `depth` (along +y), `base` (floor elevation), `height`, `typeOverrides` |
| `FaceKey` | `types.ts` | `bottom`, `top`, `north`, `south`, `east`, `west` |
| `SurfaceType` | `types.ts` | `floor`, `externalWall`, `internalWall`, `ceiling`, `roof` |
| `BoundaryCondition` | `surfaces.ts` | `outdoors`, `ground`, `surface` |
| `Surface` | `surfaces.ts` | `id` (`<roomId>:<face>`), 4 `vertices`, unit `normal`, `area`, `type { auto, effective, overridden }`, `boundary`, `partners` |
| `Partner` | `surfaces.ts` | the facing surface of another room, plus `overlap` (4 vertices in this surface's plane), `area`, `full` |
| `Model` | `types.ts` | `rooms`, `northAngle`, `site` |
| `Site` | `types.ts` | `name`, `latitude`, `longitude`, `timeZone`, `elevation`, each `null` when not set |

The project file (`src/model/project.ts`, `format` `"solid-project"`, `schemaVersion` 1) stores `units`, `gridSize`, `snap`, `northAngle`, `site` and `rooms` (`id`, `name`, `x`, `y`, `width`, `depth`, `base`, `height`, `typeOverrides`). It stores **no** surfaces, boundaries, partners or overlaps. `deriveSurfaces(model)` recomputes them (D26). An export therefore reads the derived `SurfaceSet`, never the file text. All lengths are metres in the model, whatever units the user sees. EnergyPlus also takes metres (`\units m` on the vertex fields, IDD).

### 1.2 The mapping table

| solid | EnergyPlus object and field | Value or rule | Status |
| --- | --- | --- | --- |
| `Room` | `Zone` | One `Zone` per room. `Name` is required (IDD). The other `Zone` fields keep their defaults. Origin fields (`X Origin`, `Y Origin`, `Z Origin`) stay 0 and the vertices carry the position (see 1.5) | IDD, I/O Ref |
| `Room` and `Space` | `Space` (fields `Name`, `Zone Name`, …) | `Space` exists in v24.1.0 and is optional. "If a Zone has no Space(s) specified … a default Space … will be created" (I/O Ref). solid writes **no** `Space` objects while one room is one zone, and leaves the field `Space Name` of each surface empty. A later phase that splits one room into several thermal spaces would add them | IDD, I/O Ref |
| `Surface.type.effective` | `BuildingSurface:Detailed`, `Surface Type` | The IDD keys are `Floor`, `Wall`, `Ceiling`, `Roof`. See 1.3 for how solid's five types map | IDD |
| `Surface.boundary` `outdoors` | `Outside Boundary Condition` = `Outdoors`, `Sun Exposure` = `SunExposed`, `Wind Exposure` = `WindExposed` | Both exposure fields default to those values in the IDD. The export still writes them out | IDD |
| `Surface.boundary` `ground` | `Outside Boundary Condition` = `Ground` | Exposure fields `NoSun` and `NoWind` are the usual choice for a ground contact floor. This is a proposal | IDD |
| `Surface.boundary` `surface` | `Outside Boundary Condition` = `Surface`, `Outside Boundary Condition Object` = the name of the partner piece | One partner per surface, and each names the other (V1). See 1.4 for why this forces splitting | IDD, I/O Ref, source |
| `Surface.vertices` | `Vertex 1 X-coordinate` … `Vertex 4 Z-coordinate`, with `Number of Vertices` = 4 | In metres, in solid's order, which matches `GlobalGeometryRules` (1.5) | IDD |
| `Model.northAngle` | `Building`, `North Axis` | Same meaning, same unit (degrees, clockwise positive). See 1.6 | IDD, I/O Ref |
| `Model.site` | `Site:Location`: `Name`, `Latitude`, `Longitude`, `Time Zone`, `Elevation` | One to one. See 1.7 | IDD, I/O Ref |
| project settings (`units`, `gridSize`, `snap`) | none | Display and editing settings. They do not reach EnergyPlus | n/a |

Other EnergyPlus fields on these objects (`Construction Name`, `View Factor to Ground`) are not in the solid model. `Construction Name` is **required** on `BuildingSurface:Detailed` (IDD), so an export needs a construction for every surface. That is an open question for the loads phase (section 1.9). `View Factor to Ground` defaults to `autocalculate` (IDD), and solid would leave it blank.

### 1.3 Surface type

`BuildingSurface:Detailed` accepts `Floor`, `Wall`, `Ceiling` and `Roof` (IDD). The I/O Reference says the field is "used primarily for convenience", and that EnergyPlus "uses this field's designation, along with the calculated tilt of the surface, to issue warning messages when tilts are 'out of range'". The heat balance uses the calculated tilt.

| solid face | solid `auto` type | EnergyPlus `Surface Type` |
| --- | --- | --- |
| `bottom` | `floor` (always) | `Floor` |
| `top`, boundary `outdoors` or `ground` | `roof` | `Roof` |
| `top`, boundary `surface` | `ceiling` | `Ceiling` |
| `north`, `south`, `east`, `west` (any boundary) | `externalWall` or `internalWall` | `Wall` |

Proposal: the export takes `Surface Type` from the **face and the boundary** (the `auto` column), not from `type.effective`. solid lets the user override the type of any face to any of the five types (`typeOverrides`, `src/model/room.ts`), and an overridden type that disagrees with the geometry (for example a `ceiling` label on a wall) would give EnergyPlus tilt warnings. Open question: should an export warn on an overridden face, or ignore the override silently? The override changes no geometry and no boundary in solid (D30).

### 1.4 Boundary conditions, partners and splitting

**The values EnergyPlus offers.** The IDD keys for `Outside Boundary Condition` on `BuildingSurface:Detailed` are `Adiabatic`, `Surface`, `Zone`, `Outdoors`, `Foundation`, `Ground`, `GroundFCfactorMethod`, `OtherSideCoefficients`, `OtherSideConditionsModel`, `GroundSlabPreprocessorAverage`, `GroundSlabPreprocessorCore`, `GroundSlabPreprocessorPerimeter`, `GroundBasementPreprocessorAverageWall`, `GroundBasementPreprocessorAverageFloor`, `GroundBasementPreprocessorUpperWall` and `GroundBasementPreprocessorLowerWall`.

| solid | Use now | Later phases may want |
| --- | --- | --- |
| `outdoors` | `Outdoors`, with `SunExposed` and `WindExposed` | `Adiabatic` for a wall between a modelled room and a space solid does not model |
| `ground` | `Ground` | `Foundation` (needs a `Foundation:Kiva` object, not checked in this note), or one of the `GroundSlabPreprocessor…` and `GroundBasementPreprocessor…` values (need the Slab and Basement preprocessors), for slab and basement floors and below-grade walls. Phase 1 marks only a `bottom` with base elevation at or below 0 (within EPS) as `ground`. A below-grade wall is `outdoors` today (D30) |
| `surface` | `Surface` plus the partner's name | `Zone` is **not** planned. It makes EnergyPlus create the other side itself ("an interzone surface in which the other surface is not put in the input file", I/O Ref). solid will not use it, because a partly shared surface needs a split piece anyway |
| none | none | `OtherSideCoefficients`, `OtherSideConditionsModel`, `GroundFCfactorMethod`: advanced values for custom exterior conditions and C/F-factor floors. Not planned |

**Why EnergyPlus needs splitting (V1).** A surface with `Surface` names exactly one partner in `Outside Boundary Condition Object`, and EnergyPlus links the partner back to it (source: "Set opposing surface back to this one", `SurfaceGeometry.cc`). Both surfaces must exist and name each other. A different vertex count between the pair is a severe error that stops the run ("Vertex size mismatch between base surface … and outside boundary surface"). Areas that differ by more than 2% give a warning ("InterZone Surface Areas do not match as expected and might not satisfy conservation of energy"). Tilts that are not opposite within 1°, and wall azimuths that are not opposite within 1°, give warnings. Verified in `SurfaceGeometry.cc` v24.1.0 and the I/O Reference (V1).

A solid surface can have several partners, or a partner that covers only part of it (`Partner.full` is false). Example: fixture T2 in PLAN §3.13, where one wall of room L faces two rooms. One EnergyPlus surface cannot name two partners. The export must split.

**The splitting algorithm (informative; PLAN §3.13 "Later splitting").** For each solid surface S with partners P1 … Pk:

1. For each partner Pi, make one **matched piece** from the stored `overlap` of S with Pi. It lies in S's plane and has S's winding (counterclockwise seen from outside S). It names Pi's matching piece as `Outside Boundary Condition Object`, and `Outside Boundary Condition` is `Surface`.
2. Pi's surface gets the matching piece from its own stored overlap with S. Both overlaps are built by one helper (`rectPolygon`, `src/model/geometry.ts`), so the two pieces are the same four points in reverse order, which is the shape EnergyPlus wants for a pair (D28). The pair then has equal vertex counts and equal areas, and is exactly opposite in tilt and azimuth, so it passes the checks listed above. If Pi is itself partly shared, it is split by the same rule, and its other pieces pair with its other partners.
3. Cut the **rest** of S (S minus all overlaps) into rectangles. Each rest piece gets the non-partner rule: `Ground` for a `bottom` at grade, `Outdoors` otherwise. Use a rectangle decomposition (for example, a sweep along the surface's two in-plane axes, cutting at every overlap edge), then merge neighbouring rest cells that form a larger rectangle.
4. Every piece keeps the face of S for its `Surface Type` (1.3) and takes a new unique name (1.8).
5. The pieces of one surface together must cover S exactly once. An export check: the sum of piece areas equals `Surface.area` within the 1e-6 m rounding of the model (K6).

**What an export must reject or resolve first (K7).** When two rooms' volumes overlap (the model allows it), the overlaps of one surface can overlap each other, and step 3 would double-count. The export must reject such a model or resolve it first. Also, two partner faces are accepted when their planes differ by up to `EPS` (0.5 mm, `geometry.ts`), so a pair's two overlaps can sit up to 0.5 mm apart. EnergyPlus's vertex input resolution is 1 mm (V2). Proposal: the export writes both pieces of a pair on one shared plane (the first room's). This is a proposal; the tolerance rule is an open question (1.9).

### 1.5 Vertex order

`GlobalGeometryRules` has the required fields `Starting Vertex Position` (keys `UpperLeftCorner`, `LowerLeftCorner`, `UpperRightCorner`, `LowerRightCorner`), `Vertex Entry Direction` (keys `Counterclockwise`, `Clockwise`) and `Coordinate System` (keys `Relative`, `World`) (IDD). The I/O Reference says surfaces are "always specified as being viewed from the outside of the zone to which they belong", and that the coordinate system is right-handed with X east, Y north and Z up.

solid writes **`UpperLeftCorner`, `Counterclockwise`**. The rows below are the code (`rectPolygon`) for a room with x0 = `x`, x1 = `x + width`, y0 = `y`, y1 = `y + depth`, z0 = `base`, z1 = `base + height`:

| Face | Outward normal | v1 | v2 | v3 | v4 |
| --- | --- | --- | --- | --- | --- |
| south | −y | (x0, y0, z1) | (x0, y0, z0) | (x1, y0, z0) | (x1, y0, z1) |
| east | +x | (x1, y0, z1) | (x1, y0, z0) | (x1, y1, z0) | (x1, y1, z1) |
| north | +y | (x1, y1, z1) | (x1, y1, z0) | (x0, y1, z0) | (x0, y1, z1) |
| west | −x | (x0, y1, z1) | (x0, y1, z0) | (x0, y0, z0) | (x0, y0, z1) |
| top | +z | (x0, y1, z1) | (x0, y0, z1) | (x1, y0, z1) | (x1, y1, z1) |
| bottom | −z | (x0, y1, z0) | (x1, y1, z0) | (x1, y0, z0) | (x0, y0, z0) |

- The south row is the I/O Reference's own example south wall, `(0,0,H) (0,0,0) (A,0,0) (A,0,H)`, with A = `width` and H = `height`.
- Tops and bottoms start at the plan north-west corner. The I/O Reference says: "For horizontal surfaces, any vertex may be chosen as the starting position, but the Vertex Entry Direction convention must be followed." Seen from outside (above for a top, below for a bottom) they run counterclockwise.
- The right-hand rule on (v2 − v1) × (v3 − v2) gives the outward normal in every row (a unit test checks this with Newell's method).
- solid rounds coordinates to 1e-6 m. EnergyPlus's vertex input resolution is 1 mm (V2), so the rounding is below what EnergyPlus reads.

**Relative or World.** With `Relative`, EnergyPlus applies the Building North Axis, the Zone Direction of Relative North and the Zone origin to each vertex. With `World`, "World coordinates do not use these values" (I/O Ref, `GlobalGeometryRules`). Two ways to write `northAngle`, see 1.6. Proposal: write `Relative` and zone origins of 0. Then the file holds solid's plan coordinates unchanged and `North Axis` carries the rotation, which is also the easiest to read back and compare. Open question: confirm with a test run in a later phase that `Relative` with a non-zero `North Axis` gives the expected solar azimuths.

### 1.6 North angle

`northAngle` in solid is degrees in [0, 360), clockwise positive, measured from true north to the model's +y axis (PLAN §3.14, D31). `Building`, `North Axis` is "specified in degrees from 'true north' (clockwise is positive)", default 0 (IDD, I/O Ref). They are the same quantity (V4). The export copies the value.

The I/O Reference also says the value of North Axis is **ignored** if a coordinate system other than `Relative` is used, and `SurfaceGeometry.cc` warns about it for the `World` system (V4). So an export has two valid forms:

| Form | `GlobalGeometryRules` `Coordinate System` | What the export writes |
| --- | --- | --- |
| A (proposed) | `Relative` | `Building` `North Axis` = `northAngle`. Vertices as in the model |
| B | `World` | `Building` `North Axis` = 0 (it is ignored anyway). The export rotates every vertex about the vertical axis itself, so that the vertices are in true-north world coordinates |

Writing `northAngle` into `North Axis` **and** rotating the vertices would count the rotation twice under `Relative`, and writing it under `World` has no effect. This is why the note records the rule. "Plan north" in the Project settings dialog is the model's +y axis, and "true north" is the geographic one.

### 1.7 Site

| solid `Site` field | `Site:Location` field | Allowed (solid = IDD) | Notes |
| --- | --- | --- | --- |
| `name` | `Name` (required, IDD) | trimmed text, at most 100 characters | The IDD header says alpha fields are limited to 100 characters. When `name` is `null` the export needs a default name |
| `latitude` | `Latitude` | −90 to +90 degrees, north positive | IDD default 0.0 |
| `longitude` | `Longitude` | −180 to +180 degrees, east positive | IDD default 0.0 |
| `timeZone` | `Time Zone` | −12 to +14 hours from GMT, west negative | IDD default 0.0 |
| `elevation` | `Elevation` | −300 to below 8900 metres (`\maximum< 8900.0`) | IDD default 0.0 |

solid validates the same ranges, so a later export never rejects a value solid accepted. Open question: when a field is `null`, does the export write the IDD default (0.0) or refuse to run? A silent 0.0 latitude would run a simulation for the equator. Proposal: refuse and tell the user which field is empty. Also: a weather file's own location overrides `Site:Location` for weather-file runs (I/O Ref, V5), so a mismatch between the two needs a warning, not an error.

### 1.8 Surface naming

EnergyPlus names are text keys that other objects refer to. The I/O Reference says Zone, Space, ZoneList and SpaceList names "must be unique across" each other. The IDD limits alpha fields to 100 characters. solid's room names are free text and need not be unique, and the surface id is `<roomId>:<face>` with a UUID in it, which is far too long and ugly for a name.

Proposal:

- Zone name: the room name, cleaned to a safe set of characters, with a short numeric suffix when two rooms clean to the same name (`Office`, `Office 2`). Never use a UUID.
- Surface name: `<zone name>:<face>` for an unsplit surface, and `<zone name>:<face>:<k>` for the k-th piece of a split surface. A matched pair needs two different names (one in each zone), which this scheme gives.
- The export writes a **name map** next to the epJSON file: EnergyPlus name → solid `roomId` and `SurfaceId` (and piece number). Results come back keyed by EnergyPlus names, and the map is how loads reach the right room, including after a user renames the room. fluid's side of this is in [FLUID_INTERFACE.md](FLUID_INTERFACE.md).
- Open question: whether EnergyPlus compares names case-insensitively, and which characters epJSON allows in names. Not checked in this note.

### 1.9 Open questions for the mapping

1. **Constructions and materials.** `Construction Name` is required on `BuildingSurface:Detailed` (IDD). Phase 1 has none. Where do constructions come from (a default set, a user choice per surface)? Interzone surfaces that are not symmetrical need two constructions with the layers reversed (I/O Ref).
2. **Internal gains, schedules, infiltration, ventilation.** Not modelled. A loads run needs at least a default for each.
3. **Tolerance rule** between partner planes (1.4) and the rule for overlapping room volumes (K7).
4. **Below-grade walls.** solid marks them `outdoors`. EnergyPlus would want `Foundation` or a preprocessor value for them.
5. **Overridden types** (1.3).
6. **Empty site fields** (1.7).
7. **Non-rectangular rooms** in later phases. `BuildingSurface:Detailed` takes any number of vertices (IDD, `Number of Vertices` minimum 3), so the mapping already allows polygons. The splitting algorithm of 1.4 would then need a general polygon clip.

---

## 2. Planned route

The route is the one SPEC R7.3 gives. This section adds the objects and the open points.

1. solid writes an **epJSON** file from the model. It holds the objects of section 1, plus, **per room**, one `ZoneHVAC:IdealLoadsAirSystem`, and **no HVAC system**.
2. solid runs EnergyPlus on it with design days (section 4).
3. solid reads the room loads from EnergyPlus's output and hands them to fluid (see [FLUID_INTERFACE.md](FLUID_INTERFACE.md)).

**Per room, the ideal loads set.** Fields below are from the v24.1.0 IDD.

| Object | Fields solid sets | Why |
| --- | --- | --- |
| `ZoneHVAC:IdealLoadsAirSystem` | `Name`, `Zone Supply Air Node Name` (required). `Zone Exhaust Air Node Name` and `System Inlet Air Node Name` are optional. Leave `Heating Limit` and `Cooling Limit` at the IDD default `NoLimit`, so the object delivers whatever the zone needs | The ideal loads object supplies the air that holds the zone at its setpoints. Its heating and cooling output is the room load |
| `ZoneHVAC:EquipmentList` | `Name`, then `Zone Equipment 1 Object Type` = `ZoneHVAC:IdealLoadsAirSystem`, `Zone Equipment 1 Name`, `Zone Equipment 1 Cooling Sequence` = 1, `Zone Equipment 1 Heating or No-Load Sequence` = 1 | Connects the object to the zone |
| `ZoneHVAC:EquipmentConnections` | `Zone Name`, `Zone Conditioning Equipment List Name`, `Zone Air Inlet Node or NodeList Name`, `Zone Air Node Name`, `Zone Return Air Node or NodeList Name` | The node plumbing of the zone. The supply node must be the one named in the ideal loads object |
| `ZoneControl:Thermostat` with `ThermostatSetpoint:DualSetpoint` | `ZoneControl:Thermostat`: `Zone or ZoneList Name`, `Control Type Schedule Name`, `Control 1 Object Type`, `Control 1 Name`. `ThermostatSetpoint:DualSetpoint`: `Heating Setpoint Temperature Schedule Name`, `Cooling Setpoint Temperature Schedule Name` | The room setpoints. Where they come from (a project setting, per room) is not modelled in Phase 1 and is an open question |
| `Output:Variable` | `Key Value`, `Variable Name`, `Reporting Frequency` (keys include `Timestep` and `Hourly`) | The load output. For the key `Zone Ideal Loads Zone Sensible Heating Rate` and the cooling and latent variants, see below |

**The output variables.** `PurchasedAirManager.cc` (v24.1.0) registers `Zone Ideal Loads Zone Sensible Heating Rate`, `Zone Ideal Loads Zone Sensible Cooling Rate`, `Zone Ideal Loads Zone Latent Heating Rate` and `Zone Ideal Loads Zone Latent Cooling Rate`, in watts, keyed by the name of the ideal loads object. Energy and total variants exist too (`… Energy`, `… Total Heating Rate`, `… Total Cooling Rate`). One ideal loads object per room means the key is a per-room key. solid's name map (1.8) turns it back into a room id. The meaning of "zone" loads, and whether they leave out the outdoor air load, must be confirmed against the I/O Reference's output section before the loads phase. This note has not read it.

**Spawn of EnergyPlus (V6).** The Modelica Buildings Library's Spawn `Building` model takes an **IDF** file (`idfName`) plus weather files, and is pinned to one EnergyPlus version (Buildings 13 uses `EnergyPlus_24_2_0`, for example). Spawn removes the HVAC objects from the IDF and replaces them with Modelica. This was read in the library documentation only, not run. So:

- Spawn needs the **same building** (zones, surfaces, constructions, internal gains) but as an IDF, at Spawn's pinned EnergyPlus version. solid's epJSON must be **converted** to IDF. EnergyPlus ships a conversion tool, which this note has not checked. The conversion step is named here and left open.
- The version question is open: solid's first export targets one EnergyPlus version (this note was checked against 24.1.0), while Spawn is pinned to another (24.2.0 in the example). A version-to-version transition utility exists in EnergyPlus's distribution; this note has not checked how well it works for epJSON. Choose one version for both when the loads phase begins, or accept a conversion.
- Because Spawn removes HVAC itself, solid's ideal loads objects cause no conflict.
- This does not affect Phase 1.

**Open questions for the route.** The EnergyPlus version to pin. Where solid runs EnergyPlus (a local install the user provides, or a service). How a run is started from a browser app. How long a run takes for 50 rooms. How errors reach the user (EnergyPlus `.err` file lines for a rejected model).

---

## 3. Shading

EnergyPlus computes shading from geometry. It needs shading inputs that Phase 1 does not hold. For each one: the EnergyPlus object family (names verified in the v24.1.0 IDD), and what solid's model would need to hold.

| Need | EnergyPlus objects | What solid would need to hold |
| --- | --- | --- |
| **Windows and doors** | `FenestrationSurface:Detailed`: `Name`, `Surface Type` (keys `Window`, `Door`, `GlassDoor`, `TubularDaylightDome`, `TubularDaylightDiffuser`), `Construction Name`, `Building Surface Name`, `Outside Boundary Condition Object`, `Multiplier`, `Number of Vertices` (3 or 4), then the vertices | An opening per surface: a rectangle in the surface's plane (position and size, in the same coordinates as the surface), a type, and a construction. Openings must lie inside the surface piece that holds them. When a partly shared wall is split (1.4), each opening belongs to one piece. Interzone openings need a partner opening on the other side, named in `Outside Boundary Condition Object` |
| **Overhangs and fins** | `Shading:Overhang` (`Window or Door Name`, `Height above Window or Door`, `Tilt Angle from Window/Door`, `Left extension from Window/Door Width`, `Right extension from Window/Door Width`, `Depth`) and `Shading:Fin` (left and right: `Extension from Window/Door`, `Distance Above Top of Window`, `Distance Below Bottom of Window`, `Tilt Angle from Window/Door`, `Depth`) | A few numbers per opening (depth, offset, extensions, tilt). They hang off the opening, so they depend on the opening model. Free-standing overhangs, such as a roof extension or canopy, are better modelled as shading surfaces (next row) |
| **Site shading** (neighbours, trees) | `Shading:Site:Detailed` and `Shading:Building:Detailed` (`Name`, `Transmittance Schedule Name`, `Number of Vertices`, vertices). `Shading:Zone:Detailed` is the third object of the family (named in the I/O Reference; not read in the IDD for this note) | Free polygons that are not rooms: neighbouring buildings (boxes, as a set of polygons), tree canopies, with a position, a size, and a transmittance (a constant or a seasonal schedule for deciduous trees). They need their own place in the model and their own selection and editing tools. Open question: which coordinate system `Shading:Site:Detailed` and `Shading:Building:Detailed` use with a non-zero `northAngle`, and how they relate to 1.6. Not checked in this note |
| **Blind and shade controls** | `WindowShadingControl`: `Name`, `Zone Name`, `Shading Type` (keys include `InteriorShade`, `ExteriorShade`, `ExteriorScreen`, `InteriorBlind`, `ExteriorBlind`, `BetweenGlassShade`, `BetweenGlassBlind`, `SwitchableGlazing`), `Shading Control Type` (keys include `AlwaysOn`, `AlwaysOff`, `OnIfScheduleAllows`, `OnIfHighSolarOnWindow`, `OnIfHighZoneAirTemperature`, `OnIfHighZoneCooling`, `OnIfHighGlare`), `Schedule Name`, `Setpoint`, `Shading Control Is Scheduled`, `Shading Device Material Name`, and the list `Fenestration Surface 1 Name` … | A shading device and a control rule per group of openings: the device kind, its material, the control type and setpoint, and a schedule. The same objects work for loads on design days, so a blind that closes under high solar changes the cooling day peak |

**Notes for the loads phase.** Shading changes cooling loads on design days most. Heating design days normally have no sun (section 4), so shading hardly matters for the heating side. The `Solar Distribution` field of `Building` (keys `MinimalShadowing`, `FullExterior`, `FullInteriorAndExterior`, `FullExteriorWithReflections`, `FullInteriorAndExteriorWithReflections`; default `FullExterior`) decides how detailed the shading calculation is. solid would set it, and an open question is which key for the first loads round. Glazing needs a construction with optical data, so the window model and the construction model arrive together.

---

## 4. Loads direction

SPEC §8 states the owner's direction. This section works it out as a design note.

**The direction.** A single peak heating and cooling load per room is acceptable only for the first loads round. The target is **transient loads, calculated for monthly design days on both the cooling and the heating side**. A transient load is a time series (for example hourly) per room, per design day. [FLUID_INTERFACE.md](FLUID_INTERFACE.md) is built around that: a single peak is the special case of a series, so neither project builds around one number.

**How EnergyPlus gets a design day.** Two object families (I/O Reference, group Location and Climate; objects in the IDD):

- `SizingPeriod:DesignDay`: a synthetic day built from parameters. Fields include `Month`, `Day of Month`, `Day Type` (keys include `SummerDesignDay`, `WinterDesignDay`), `Maximum Dry-Bulb Temperature`, `Daily Dry-Bulb Temperature Range`, `Humidity Condition Type` (keys include `WetBulb`, `DewPoint`, `HumidityRatio`, `Enthalpy`), `Barometric Pressure`, `Wind Speed`, `Wind Direction`, `Solar Model Indicator` (keys include `ASHRAEClearSky`, `ASHRAETau`, `ZhangHuang`, `Schedule`) and `Sky Clearness`.
- `SizingPeriod:WeatherFileDays` (`Begin Month`, `Begin Day of Month`, `End Month`, `End Day of Month`, …) and `SizingPeriod:WeatherFileConditionType` (`Period Selection`, with keys such as `SummerExtreme`, `SummerTypical`, `WinterExtreme`, `WinterTypical`): run days taken from an attached weather file. The I/O Reference calls these "longer design periods". `Period Selection` picks a period of the file by kind, not one day per month, so it does not give monthly days by itself.

**What is published.** Monthly **cooling** design conditions exist as published climatic design data (the ASHRAE Handbook of Fundamentals climatic data, which are also distributed in design-day files). Monthly **heating** design days do not exist as standard data; the published heating conditions are annual (for example a 99.6% annual value). This statement rests on the owner's direction in SPEC §8 and the architect's reading. This note has not checked the ASHRAE tables themselves. The first loads phase must confirm what is published and under which licence.

**Outputs for a transient run.** One `Output:Variable` per load variable (section 2), `Reporting Frequency` `Hourly` or `Timestep`, for each design day. How a Timestep value converts to an hourly series for fluid is in [FLUID_INTERFACE.md](FLUID_INTERFACE.md).

### 4.1 Options for generating monthly heating design days

Each option produces, for each month, one `SizingPeriod:DesignDay` (or weather file days) describing a cold day for that month. "Heating day" below means a day for which the room heating load is calculated.

**Option A: statistics of the weather file, per month.**
For each month, compute from the hourly dry-bulb temperatures of the weather file a low percentile (for example the 1st percentile of the month's hours, or the mean of the month's daily minima minus some number of standard deviations). Build a design day from it, together with the month's mean daily range, mean wind speed and mean barometric pressure. Note that `SizingPeriod:DesignDay` is parameterised by `Maximum Dry-Bulb Temperature` and `Daily Dry-Bulb Temperature Range`, so a heating day's low is the maximum minus the range. The recipe must set both, and how is a point to check.

- Pros: simple, repeatable, easy to explain, comes out of a data set the user already has. The percentile is a parameter the user can understand and change.
- Cons: a percentile of hourly values does not describe a whole day, so the day's shape comes from the generic design day profile, not from real weather. Percentiles from one file reflect one set of years.
- Open questions: which percentile (1%, 0.4%?) and does it match the annual 99.6% heating value in a winter month, so that the coldest month agrees with standard practice? What humidity, solar and wind does a heating day get (the usual heating design day has no solar; whether to set `Solar Model Indicator` to `Schedule` with zero schedules, or to use `ASHRAEClearSky` with a high `Sky Clearness`, is not checked)? Which weather file, and how many years?

**Option B: the coldest actual days of each month, run as weather-file days.**
For each month, find in the weather file the day (or the few days) with the lowest daily mean (or minimum) dry-bulb temperature, and run it with `SizingPeriod:WeatherFileDays`, giving that date as begin and end.

- Pros: real hourly weather, real wind and real solar, a realistic day shape, and a coherent set of values for all variables. No synthetic profile assumptions. Easy to explain ("the coldest January day in the file").
- Cons: depends entirely on the file. A typical-year file (for example a TMY, which is built from the most typical months of many years) hides extremes, so its coldest day is not an extreme. The coldest day by temperature may not be the day with the highest heating load (wind, thermal mass and the day before matter). One day per month gives no statistical meaning, no "99.6%" idea.
- Open questions: what is "coldest" (daily minimum, daily mean, or by heating degree hours)? How many days per month (one, or the worst three in a row)? Which file (typical year, or an extreme-year file), and for how many years? Whether a run of one day, started from a warm-up, represents the real day when the days before it were warmer (a multi-day period would show more)?

**Option C: a design-day shape fitted to monthly extremes.**
Take monthly extreme values (the monthly minimum dry-bulb, or a low percentile of the daily minima, from the weather file or from a statistics file that comes with it) and build the design day by the same recipe EnergyPlus's standard design days use: extreme temperature, a daily range (for example the monthly mean range), the default profile, and constant wind and humidity.

- Pros: one recipe for all 12 months and for cooling too, so heating and cooling days have the same structure and the same fields. Works with only a few statistics, which is useful where a full weather file is missing. Produces the same kind of object as the published annual days, so the results are comparable with them.
- Cons: the fit is a design decision that solid (or the owner) must defend. The monthly extremes still come from some period of record. It invents a day shape, as Option A does.
- Open questions: which extreme (absolute minimum, mean of annual extremes, a percentile)? How to treat the range, wind, humidity and solar? How to validate the fit (compare against Option B's real days)?

**Option D: scale the annual heating day by the monthly climate.**
Start from the published annual heating design day (for example the 99.6% day) and shift its temperature for each month by the difference between that month's mean temperature and the coldest month's mean temperature.

- Pros: anchored in published data, which engineers already accept. Cheap, needs only monthly means.
- Cons: assumes the extreme departs from the monthly mean by the same amount in every month, which is not true (winter extremes are larger than summer ones). The shift is an invention that the design note cannot justify without data.
- Open questions: the rule for the shift (offset or ratio), and whether it fits months outside the heating season, where the heating load may be zero.

**Comparison.**

| | A statistics | B real days | C fitted day | D scaled annual |
| --- | --- | --- | --- | --- |
| Real day shape | no | yes | no | no |
| Needs a full weather file | yes | yes | no (statistics are enough) | no |
| Anchored in published data | no | no | partly | yes |
| Effort | low | medium | medium | low |
| Defensible to a reviewer | medium | high for realism, low for "design" | depends on the fit | low |

A sensible path (a proposal, not a decision): start with B for a first transient round, since it needs no design decisions and gives realistic series, and use A or C to build the "design" day later, validating it against B.

### 4.2 Weather data source (open)

The weather file source is open (SPEC §8). Questions that apply to every option: where the files come from (the EnergyPlus weather page, the climate.onebuilding.org collection, or a user-supplied EPW; this note has not checked any of them), their licence and whether solid may bundle them, how the user picks the right one for a site (from `Site:Location`?), how a project stores the choice (the project file has no field for it), which file types are used (an EPW weather file, a DDY design day file, a STAT statistics file), and typical-year versus extreme-year files. A weather file's own location overrides `Site:Location` for weather-file runs (I/O Ref, V5).

### 4.3 The open questions of SPEC §8

SPEC §8 lists two open items for later phases, and this note answers neither. It records them with the options:

1. **The load method:** EnergyPlus room loads with ideal loads, on monthly heating and cooling design days, moving to transient loads. Open: **how to generate monthly heating design days** (4.1), **the weather data source** (4.2), and **when to adopt Spawn** (section 2: Spawn needs an IDF at its pinned EnergyPlus version, so the answer depends on the version question there).
2. **The exact format for handing loads to fluid's `room` objects:** time series per room and design day (R7.4). A single peak is acceptable only for the first round. See [FLUID_INTERFACE.md](FLUID_INTERFACE.md).

---

## 5. Sources

All EnergyPlus statements rest on version **24.1** (release v24.1.0), except where Spawn is named.

| Id | Source | Used for |
| --- | --- | --- |
| IDD | EnergyPlus v24.1.0, `idd/Energy+.idd.in`: <https://github.com/NREL/EnergyPlus/blob/v24.1.0/idd/Energy%2B.idd.in> | Every object, field and key named in this note: `Building`, `GlobalGeometryRules`, `Zone`, `Space`, `BuildingSurface:Detailed`, `FenestrationSurface:Detailed`, `Shading:Overhang`, `Shading:Fin`, `Shading:Site:Detailed`, `Shading:Building:Detailed`, `WindowShadingControl`, `Site:Location`, `SizingPeriod:DesignDay`, `SizingPeriod:WeatherFileDays`, `SizingPeriod:WeatherFileConditionType`, `ZoneHVAC:IdealLoadsAirSystem`, `ZoneHVAC:EquipmentList`, `ZoneHVAC:EquipmentConnections`, `ZoneControl:Thermostat`, `ThermostatSetpoint:DualSetpoint`, `Output:Variable`. Checked by reading the object definitions in the file for this note (task t_c5fe10a1) |
| IOREF-GEOM | EnergyPlus 24.1 Input Output Reference, group "Thermal Zone Description/Geometry" (sections Space, Zone, Surface(s), GlobalGeometryRules, Surface Vertices, BuildingSurface:Detailed): <https://bigladdersoftware.com/epx/docs/24-1/input-output-reference/group-thermal-zone-description-geometry.html> | Space optional, Zone names unique, outside boundary values, "viewed from the outside", the south wall example, horizontal start vertex, `Relative` and `World`, surface type and tilt warnings |
| IOREF-SIM | EnergyPlus 24.1 Input Output Reference, group "Simulation Parameters" (`Building`): <https://bigladdersoftware.com/epx/docs/24-1/input-output-reference/group-simulation-parameters.html> | `Building` `North Axis` (V4) |
| IOREF-LOC | EnergyPlus 24.1 Input Output Reference, group "Location and Climate" (`Site:Location`, `SizingPeriod:DesignDay`, "Longer Design Periods"): <https://bigladdersoftware.com/epx/docs/24-1/input-output-reference/group-location-climate-weather-file-access.html> | `Site:Location` (V5), design day and weather-file-day objects |
| SRC-SG | EnergyPlus v24.1.0 `src/EnergyPlus/SurfaceGeometry.cc`: <https://github.com/NREL/EnergyPlus/blob/v24.1.0/src/EnergyPlus/SurfaceGeometry.cc> | The interzone checks (V1): "Set opposing surface back to this one", "Vertex size mismatch between base surface … and outside boundary surface", "InterZone Surface Areas do not match as expected and might not satisfy conservation of energy" (present in the file; the 2% area limit and the 1° limits are as read by the architect in PLAN §2 and not re-read here), and the World coordinate North Axis warning (V4) |
| SRC-PAM | EnergyPlus v24.1.0 `src/EnergyPlus/PurchasedAirManager.cc`: <https://github.com/NREL/EnergyPlus/blob/v24.1.0/src/EnergyPlus/PurchasedAirManager.cc> | The `Zone Ideal Loads …` output variable names and units (W), keyed by the ideal loads object name |
| PLAN-V | [PLAN.md §2](PLAN.md): the architect's domain checks **V1 to V6** (2026-12-08), made against the 24.1 Input Output Reference, the v24.1.0 IDD and the v24.1.0 source | V1 partner geometry, V2 vertex order, V3 boundary values, V4 north angle, V5 site fields, V6 Spawn |
| SPAWN | Modelica Buildings Library, Spawn `Building` model documentation (read by the architect, V6; not run) | Spawn takes an IDF, is pinned to one EnergyPlus version (for example `EnergyPlus_24_2_0` in Buildings 13), and removes HVAC objects |
| CODE | solid `main` at f8752f8: `src/model/types.ts`, `room.ts`, `geometry.ts` (`rectPolygon`, `EPS`), `surfaces.ts` (`deriveSurfaces`), `site.ts`, `project.ts` | The solid side of every mapping |

**Not checked in this note** (marked in the text): the ASHRAE climatic design data contents and licence; weather data sources; `Foundation:Kiva` and the preprocessor objects; the EnergyPlus epJSON to IDF conversion tool and the version transition tool; the I/O Reference's output section for the ideal loads variables; whether names are case-insensitive; and the 2% and 1° limits in `SurfaceGeometry.cc` (taken from PLAN §2).

PLAN.md is a project document: [PLAN.md](PLAN.md). If a later phase changes the model, update the table in 1.2 and the vertex table in 1.5 first.
