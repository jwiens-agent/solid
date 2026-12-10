# fluid interface: sketch

**Status: a sketch, not a contract.** This note describes how solid will later pass room loads to fluid's `room` objects. Nothing here is built. No field name, file layout or unit choice below is fixed, and neither project has to accept it. The note exists so that neither project builds around a single load number.

Related notes and specs:

- [ENERGYPLUS_INTERFACE.md](ENERGYPLUS_INTERFACE.md): where the loads come from (EnergyPlus ideal loads on design days), and the design-day options.
- [SPEC.md §8](../SPEC.md#8-open-questions-for-later-phases): the open questions for later phases. [SPEC R7.2 and R7.4](../SPEC.md) say what this note covers.
- fluid (read only, at `fe17926`): [README](https://github.com/jwiens-agent/fluid/blob/main/README.md), [SPEC.md](https://github.com/jwiens-agent/fluid/blob/main/SPEC.md) (R21 Room), [docs/SCHEMA.md](https://github.com/jwiens-agent/fluid/blob/main/docs/SCHEMA.md) (section 8, the v3 request).

This note was written by reading fluid's documents only. Nothing was changed in fluid, and no issue was opened on it (rule H: an issue only when one is really needed; see section 5).

---

## 1. The hand-off is a time series per room, per design day

R7.4 sets the shape. For each room, and for each design day, there is a **series** of loads over the day, for **heating** and for **cooling**. A design day is one of the monthly design days of the EnergyPlus note (a heating day or a cooling day, with a month).

- A **single peak load per room** is the special case of the first loads round. It is a series with one value per design day (the peak of that day), or the same as the maximum of a full series. The format below carries both with the same fields, so a first round with one number per room and a later round with 24 hourly values use the same file and the same import.
- Neither project assumes one number per room. solid does not collapse a series to a peak before writing it out when the full series exists, and fluid does not assume that a room has exactly one load.

**What fluid does with a series.** fluid is steady state, and in its v2 Phase 1 a room has one sensible load (`parameters.load_btu_hr`, greater than 0) and a `mode` of `heating` or `cooling` (fluid SPEC R21.2, SCHEMA section 8.1). It has no time axis ("Transient or dynamic simulation" is out of scope in fluid's SPEC). So a series reaches fluid as a **set of steady-state cases**: one fluid calculation per time step of one design day, each with that step's load set on every room. Whether fluid grows a time axis, or a "case" or "scenario" concept, or stays one case per run with the importer looping outside, is an open question (section 4).

## 2. JSON shape (sketch)

One file per solid project and loads run. Names are a proposal.

```json
{
  "format": "solid-loads",
  "schemaVersion": 0,
  "source": {
    "tool": "EnergyPlus",
    "toolVersion": "24.1.0",
    "ideal": "ZoneHVAC:IdealLoadsAirSystem",
    "project": "Tower A",
    "weatherFile": "example.epw",
    "generatedAt": "2027-01-15T10:00:00Z"
  },
  "unit": "W",
  "rooms": [
    { "id": "6f1c2b0e-0000-4000-8000-000000000001", "name": "Office 1" },
    { "id": "6f1c2b0e-0000-4000-8000-000000000002", "name": "Corridor" }
  ],
  "designDays": [
    {
      "id": "heating-01",
      "kind": "heating",
      "month": 1,
      "day": 21,
      "origin": "weather-file-days",
      "timeStepMinutes": 60,
      "steps": 24
    },
    {
      "id": "cooling-07",
      "kind": "cooling",
      "month": 7,
      "day": 21,
      "origin": "design-day",
      "timeStepMinutes": 60,
      "steps": 24
    }
  ],
  "loads": [
    {
      "designDay": "heating-01",
      "room": "6f1c2b0e-0000-4000-8000-000000000001",
      "sensible": [1210, 1190, 1175, 1160, 1150, 1150, 1180, 1250, 1300, 1280, 1240, 1200,
                   1170, 1150, 1140, 1150, 1180, 1230, 1290, 1330, 1310, 1280, 1250, 1230],
      "latent": null,
      "peak": { "sensible": 1330, "step": 19 }
    },
    {
      "designDay": "cooling-07",
      "room": "6f1c2b0e-0000-4000-8000-000000000001",
      "sensible": [0, 0, 0, 0, 0, 0, 120, 340, 610, 880, 1090, 1260,
                   1390, 1480, 1520, 1500, 1420, 1290, 1100, 820, 400, 90, 0, 0],
      "latent": null,
      "peak": { "sensible": 1520, "step": 14 }
    }
  ]
}
```

(The numbers are illustrative, not simulation output.)

- **Rooms** are keyed by solid's room `id` (the opaque `Room.id`, a UUID by default) and carry the room `name` (free text, not unique), both from `src/model/room.ts`. The `id` is the key. The `name` is for people.
- **Design days** carry `kind` (`heating` or `cooling`), `month`, `day`, the time step (`timeStepMinutes`, and the number of `steps`), and an `origin` for how the day was made (a synthetic design day, or weather-file days; see the options in [ENERGYPLUS_INTERFACE.md](ENERGYPLUS_INTERFACE.md) section 4.1). The `id` is local to the file.
- **Loads** hold, per room and design day, the **sensible** series and, if available, the **latent** series, with the unit given once in `unit`. A latent series is `null` when the run did not produce it. In EnergyPlus the source variables are `Zone Ideal Loads Zone Sensible Heating Rate` and `… Cooling Rate`, and the latent pair (see the EnergyPlus note, section 2), all in watts.
- **Sign.** Values are zero or positive. A heating day carries the heating series and a cooling day the cooling series, as in fluid, where `load_btu_hr` is greater than 0 and `mode` carries the direction. A cooling day may still have heating in some hours (and the reverse). Open: whether a day carries both series (a `heating` and a `cooling` array per room) instead of one. The sketch carries one series per day and `kind`.
- **`peak`** repeats the maximum of the series and its step. It is what a first round that wants only one number reads. It is redundant on purpose, so the single-number case needs no computation. A first round could also write only `peak` and an empty series. Open: allow that, or always write the series.
- **Units.** The file uses watts (EnergyPlus's unit). fluid's engine takes BTU/hr (`load_btu_hr`, raw IP) and shows kW in SI. The importer converts (1 W = 3.412142 BTU/hr). Open: which side converts, and to what precision.
- **Time axis.** `steps` values per series, step *k* covering minutes *k*×`timeStepMinutes` to (*k*+1)×`timeStepMinutes` of the day. Open: whether a value is the average over the step (EnergyPlus's `Zone Ideal Loads …` variables are averages over the time step; the exact reporting rule is not checked in this note) or an instant value, and how a `Timestep` series (finer than hourly) is converted to an hourly one.
- **Versioning.** `format` and `schemaVersion` follow solid's project file (`"solid-project"`, `schemaVersion` 1). The `0` above says the sketch is not a version.

## 3. How a fluid `room` could pick the loads up

**What a fluid room has today** (fluid SCHEMA.md section 8.1): `id` (a pattern-checked identifier; the UI uses `R1`, `R2`, … by convention), an optional `name`, `color`, `connectors` and `position`, and a closed `parameters` object: `mode`, `load_btu_hr`, `setpoint_f`, `airflow_mode` and `airflow_cfm`. "No other fields are allowed anywhere." The ports are supply air in and return air out. fluid draws rooms and ducts and solves the air side. It has no geometry, no envelope and no zones, and "Detailed rooms or zones (envelope, internal gains, multiple setpoints)" are out of scope in its SPEC.

**Proposal (a sketch):**

1. solid writes the loads file of section 2.
2. fluid gets an **import** step. The user opens the file and the import creates, or updates, a set of case values for the rooms in the drawing.
3. **Matching.** Each fluid room is matched to a solid room by an **id field stored on the fluid room**, holding solid's `Room.id`. The match is by id and never by name, because room names are free text and need not be unique, and a user may rename a room in either tool. The user links a fluid room to a solid room once (a picker listing the file's rooms by name), and fluid stores the link.
4. A matched room takes, for the case being calculated, `load` from the series at the chosen step, and `mode` from the design day's `kind`.
5. **What the user picks** in fluid: a design day, and a time step (or "peak"). For each, fluid runs its existing steady-state calculation. The result list across steps is the time series of fluid's own results.

**What fluid would need (fields and behaviour):**

| Need | Today in fluid | Change it would mean |
| --- | --- | --- |
| A place for the solid id on a room | None. `parameters` is closed, and unknown fields are refused anywhere | A new optional field (for example an external id) on a room. That is a schema change in fluid: a new request version, or an optional field in the current one |
| A place for a series | `load_btu_hr` is one number | Either a series per room stored in the drawing, or a separate "loads" document kept next to the drawing. A time series in the drawing file is a bigger change than one id field |
| Cases | One drawing is one calculation | A way to calculate one drawing for many (design day, step) cases and show the results as a set |
| Setpoint | `setpoint_f` on a room | The setpoints solid used in EnergyPlus (the thermostat of the ideal loads object) must agree with the fluid room's `setpoint_f`. Which tool owns it is open |
| Airflow | fluid calculates the flow from the load, or the user sets it | Nothing, as the load per case changes the flow |
| Latent load | None in fluid v2 Phase 1 (sensible only). A latent load input is listed in fluid's "Planned next: v2 Phase 2" | The latent series would be kept in the file and ignored until fluid has a latent input |

## 4. What stays open

R7.2 asks for the open questions to be named. They are:

1. **Time axis in fluid.** Does fluid add a case or time concept, or does the importer loop outside, with one fluid run per step? fluid is steady state, and its SPEC says transient and dynamic simulation are out of scope.
2. **Where the series lives:** in a separate loads file that fluid reads (as sketched), inside the fluid drawing, or in a shared project folder.
3. **The match field.** The name and type of the id field on a fluid room, and whether the link is made once by the user or by an automatic rule. What happens when a solid room is deleted or a fluid room has no match.
4. **Units and conversion**, and which side converts (section 2).
5. **Value meaning:** average over the step or instant value; the step length; how a finer series becomes hourly.
6. **One series per day or both** (heating and cooling) per room per day (section 2).
7. **Setpoints and who owns them,** since the load depends on the setpoint used in EnergyPlus and the fluid room has its own `setpoint_f` (section 3).
8. **Sensible only first.** Latent loads (SPEC R7.4 says "if available") wait for fluid's latent input.
9. **Zone multipliers and shared rooms.** If a solid room is later split into spaces, or a zone has a multiplier, the load of one fluid room may be a sum of EnergyPlus results. The file would then list, for one `room`, several sources. Not designed here.
10. **Who validates.** Whether the file has a JSON schema (as fluid's JSON contract does, in `schema/`), and who owns it.
11. **Weather and design-day provenance.** The `source` and `origin` fields record how the day was made (SPEC §8 open questions: monthly heating design days, weather data source). How much of it fluid shows is open.
12. **The first round.** Which of the two forms the first loads round writes: only `peak` per room per day, or the full series.

## 5. Questions for fluid

No issue was opened on jwiens-agent/fluid for this note, because everything here can be settled in solid's note and the questions in section 4 are for a later phase. If one becomes blocking (most likely the schema field of section 3, or the time axis in section 1), solid's side posts an issue or comment on jwiens-agent/fluid (rule H) and links it from here. Nothing is changed in the fluid repository.
