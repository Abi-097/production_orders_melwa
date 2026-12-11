/**
 * Delay departments and the explanations allowed for each one.
 * Edit this list to add/remove departments or explanations — the Delays
 * table's dropdowns are built from it.
 */
export const DEPARTMENTS: Record<string, string[]> = {
  Production: [
    "Machine Starting",
    "Limit Switch alarm",
    "Scrap Packing",
    "Coil Change",
    "Speed Adjustment",
    "Welder Setup",
    "Size Change",
    "Pipe Jamming at Run-out",
    "Flying Saw Blade Adjustment",
  ],
  "Roll Change": [
    "Roll Change and alligement",
    "Full Roll Set Changeover",
    "Sizing Roll Caliber Dressing",
    "Fin Pass Roll Regrinding",
    "Turks Head Alignment",
    "Welding Guide Roll Centering",
  ],
  Mechanical: [
    "Blade Replacement",
    "Hydraulic Leakage Repair",
    "Bearing Failure in Forming Stand",
    "Drive Shaft Coupling Breakdown",
    "Coolant Spray Nozzle Clog",
    "Pneumatic Clamp Sticking",
    "Gearbox Oil Top-up & Inspection",
  ],
  Electrical: [
    "Main Power Trip",
    "HF Welder Oscillator Fault",
    "Limit Switch Sensor Replacement",
    "PLC Error / Emergency Stop",
    "Encoder Signal Loss",
    "VFD Drive Overload",
    "Panel Cooling Fan Failure",
  ],
  Quality: [
    "Weld Seam Flattening Test",
    "Eddy Current Testing Calibration",
    "Outer Diameter Dimensional Check",
    "Zinc Coating Adhesion Test",
    "Marking / Inkjet Verification",
  ],
  Maintenance: [
    "Scheduled Preventive Maintenance",
    "Central Lubrication System Refill",
    "Air Compressor Pressure Drop",
    "Scrap Conveyor Motor Service",
  ],
};

export const DEPARTMENT_NAMES = Object.keys(DEPARTMENTS);
