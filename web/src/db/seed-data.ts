// Demo data: a fictional compact EV crossover and a stationary storage unit.
// Masses and costs are ballpark figures, good enough to make rollups and
// change impacts look realistic.

export interface PartDef {
  pn: string;
  name: string;
  material?: string;
  massKg?: number; // leaf parts only
  cost?: number; // leaf parts only
  children?: [pn: string, qty: number][];
}

export interface ProgramDef {
  code: string;
  name: string;
  description: string;
  parts: PartDef[];
}

const crossover: ProgramDef = {
  code: "EVC1",
  name: "EV-C1 Compact Crossover",
  description: "Five-seat compact electric crossover, single rear motor.",
  parts: [
    { pn: "C1-0000", name: "Vehicle, complete", children: [["C1-1000", 1], ["C1-2000", 1], ["C1-3000", 1], ["C1-4000", 1], ["C1-5000", 1], ["C1-6000", 1], ["C1-7000", 1], ["C1-8000", 1]] },

    // Body in white
    { pn: "C1-1000", name: "Body in white", children: [["C1-1100", 1], ["C1-1200", 1], ["C1-1300", 2], ["C1-1400", 1], ["C1-1500", 1]] },
    { pn: "C1-1100", name: "Front structure", children: [["C1-1101", 2], ["C1-1102", 2], ["C1-1103", 1], ["C1-1104", 1]] },
    { pn: "C1-1101", name: "Front rail", material: "Al 6061-T6 extrusion", massKg: 6.2, cost: 48 },
    { pn: "C1-1102", name: "Crush can", material: "Al 6063-T6 extrusion", massKg: 1.4, cost: 12.5 },
    { pn: "C1-1103", name: "Front bumper beam", material: "Al 7003", massKg: 4.8, cost: 61 },
    { pn: "C1-1104", name: "Front underbody casting", material: "Al high-pressure die cast", massKg: 41.5, cost: 380 },
    { pn: "C1-1200", name: "Rear underbody casting", material: "Al high-pressure die cast", massKg: 58.0, cost: 520 },
    { pn: "C1-1300", name: "Body side, half", children: [["C1-1301", 1], ["C1-1302", 1], ["C1-1303", 1], ["C1-1304", 1]] },
    { pn: "C1-1301", name: "A-pillar reinforcement", material: "Press-hardened boron steel", massKg: 5.1, cost: 22 },
    { pn: "C1-1302", name: "B-pillar reinforcement", material: "Press-hardened boron steel", massKg: 9.8, cost: 31 },
    { pn: "C1-1303", name: "Roof rail", material: "DP980 steel", massKg: 4.4, cost: 17 },
    { pn: "C1-1304", name: "Body side outer", material: "Al 6016 sheet", massKg: 7.9, cost: 44 },
    { pn: "C1-1400", name: "Closures", children: [["C1-1410", 4], ["C1-1420", 1], ["C1-1430", 1]] },
    { pn: "C1-1410", name: "Side door assembly", children: [["C1-1411", 1], ["C1-1412", 1], ["C1-1490", 2], ["C1-1413", 1], ["C1-1414", 1]] },
    { pn: "C1-1411", name: "Door inner panel", material: "Al 5182 sheet", massKg: 6.3, cost: 38 },
    { pn: "C1-1412", name: "Door outer panel", material: "Al 6016 sheet", massKg: 3.9, cost: 29 },
    { pn: "C1-1413", name: "Window regulator", material: "Steel / motor", massKg: 2.1, cost: 34 },
    { pn: "C1-1414", name: "Side glass", material: "Laminated glass", massKg: 4.6, cost: 41 },
    { pn: "C1-1420", name: "Liftgate assembly", children: [["C1-1421", 1], ["C1-1490", 2], ["C1-1422", 2]] },
    { pn: "C1-1421", name: "Liftgate inner (SMC)", material: "Sheet molding compound", massKg: 9.2, cost: 66 },
    { pn: "C1-1422", name: "Liftgate strut", material: "Steel", massKg: 0.6, cost: 9 },
    { pn: "C1-1430", name: "Frunk lid", material: "Al 6016 sheet", massKg: 7.4, cost: 52 },
    { pn: "C1-1490", name: "Closure hinge", material: "Forged steel", massKg: 0.85, cost: 6.4 },
    { pn: "C1-1500", name: "Floor, roof and panels", children: [["C1-1501", 1], ["C1-1502", 1], ["C1-1503", 1], ["C1-1504", 1]] },
    { pn: "C1-1501", name: "Front floor panel", material: "Mild steel", massKg: 14.6, cost: 28 },
    { pn: "C1-1502", name: "Roof cross members", material: "DP780 steel", massKg: 6.9, cost: 19 },
    { pn: "C1-1503", name: "Dash panel", material: "Mild steel", massKg: 9.7, cost: 24 },
    { pn: "C1-1504", name: "Sealer, adhesive and e-coat", material: "Mixed", massKg: 22, cost: 95 },

    // Battery pack
    { pn: "C1-2000", name: "HV battery pack", children: [["C1-2100", 4], ["C1-2200", 1], ["C1-2300", 4], ["C1-2400", 1], ["C1-2500", 1]] },
    { pn: "C1-2100", name: "Battery module", children: [["C1-2101", 207], ["C1-2102", 1], ["C1-2103", 46]] },
    { pn: "C1-2101", name: "Cylindrical cell 4680-format", material: "NMC cell", massKg: 0.355, cost: 8.2 },
    { pn: "C1-2102", name: "Module housing", material: "PC/ABS + Al", massKg: 4.1, cost: 35 },
    { pn: "C1-2103", name: "Cell busbar", material: "Al 1050", massKg: 0.021, cost: 0.35 },
    { pn: "C1-2200", name: "Pack enclosure (structural)", material: "Al extrusion + steel lid", massKg: 62, cost: 690 },
    { pn: "C1-2300", name: "Cooling plate", material: "Brazed Al", massKg: 3.2, cost: 74 },
    { pn: "C1-2400", name: "Battery management system", material: "PCBA", massKg: 1.3, cost: 210 },
    { pn: "C1-2500", name: "HV connector & pyrofuse", material: "Cu / PA66", massKg: 2.4, cost: 165 },

    // Drive unit
    { pn: "C1-3000", name: "Rear drive unit", children: [["C1-3100", 1], ["C1-3200", 1], ["C1-3300", 1], ["C1-3400", 1]] },
    { pn: "C1-3100", name: "Motor stator", material: "Electrical steel + Cu hairpin", massKg: 28.5, cost: 410 },
    { pn: "C1-3200", name: "Motor rotor", material: "Electrical steel + NdFeB", massKg: 14.2, cost: 290 },
    { pn: "C1-3300", name: "Inverter", material: "SiC power module PCBA", massKg: 8.9, cost: 620 },
    { pn: "C1-3400", name: "Gearbox and housing", material: "Al die cast + steel gears", massKg: 31.0, cost: 340 },

    // Chassis
    { pn: "C1-4000", name: "Chassis", children: [["C1-4100", 1], ["C1-4200", 1], ["C1-4300", 4], ["C1-4400", 1]] },
    { pn: "C1-4100", name: "Front suspension", children: [["C1-4101", 2], ["C1-4102", 2], ["C1-4103", 2], ["C1-4104", 1]] },
    { pn: "C1-4101", name: "Lower control arm", material: "Forged Al", massKg: 3.6, cost: 58 },
    { pn: "C1-4102", name: "Steering knuckle", material: "Cast Al", massKg: 4.9, cost: 64 },
    { pn: "C1-4103", name: "Front damper", material: "Steel", massKg: 4.2, cost: 72 },
    { pn: "C1-4104", name: "Front subframe", material: "Steel stamping", massKg: 18.4, cost: 120 },
    { pn: "C1-4200", name: "Rear suspension", children: [["C1-4201", 1], ["C1-4202", 4], ["C1-4203", 2]] },
    { pn: "C1-4201", name: "Rear subframe", material: "Al cast nodes + extrusions", massKg: 21.0, cost: 260 },
    { pn: "C1-4202", name: "Rear link", material: "Steel", massKg: 1.9, cost: 21 },
    { pn: "C1-4203", name: "Rear damper", material: "Steel", massKg: 3.9, cost: 66 },
    { pn: "C1-4300", name: "Wheel and tire", children: [["C1-4301", 1], ["C1-4302", 1], ["C1-4303", 5]] },
    { pn: "C1-4301", name: "Alloy wheel 19in", material: "Flow-formed Al", massKg: 11.4, cost: 145 },
    { pn: "C1-4302", name: "Tire 255/45R19", material: "Rubber", massKg: 11.8, cost: 160 },
    { pn: "C1-4303", name: "Lug nut", material: "Steel", massKg: 0.06, cost: 0.4 },
    { pn: "C1-4400", name: "Brake system", material: "Mixed", massKg: 38, cost: 540 },

    // Interior
    { pn: "C1-5000", name: "Interior", children: [["C1-5100", 2], ["C1-5200", 1], ["C1-5300", 1], ["C1-5400", 1]] },
    { pn: "C1-5100", name: "Front seat", material: "Steel frame + foam", massKg: 22.5, cost: 380 },
    { pn: "C1-5200", name: "Rear bench", material: "Steel frame + foam", massKg: 24.0, cost: 310 },
    { pn: "C1-5300", name: "IP carrier beam", material: "Mg die cast", massKg: 6.8, cost: 95 },
    { pn: "C1-5400", name: "Center display 15in", material: "LCD + Al housing", massKg: 2.7, cost: 240 },

    // Thermal
    { pn: "C1-6000", name: "Thermal system", children: [["C1-6100", 1], ["C1-6200", 1], ["C1-6300", 1], ["C1-6400", 1]] },
    { pn: "C1-6100", name: "Heat pump assembly", material: "Mixed", massKg: 16.5, cost: 720 },
    { pn: "C1-6200", name: "HVAC module", material: "PP housing + Al cores", massKg: 13.2, cost: 310 },
    { pn: "C1-6300", name: "Front radiator", material: "Brazed Al", massKg: 6.1, cost: 88 },
    { pn: "C1-6400", name: "Coolant and refrigerant", material: "Glycol / R1234yf", massKg: 11, cost: 40 },

    // Electrical
    { pn: "C1-7000", name: "Electrical and compute", children: [["C1-7100", 1], ["C1-7200", 1], ["C1-7300", 1], ["C1-7400", 1], ["C1-7500", 8]] },
    { pn: "C1-7100", name: "LV wiring harness", material: "Cu / PVC", massKg: 24, cost: 410 },
    { pn: "C1-7200", name: "HV harness", material: "Al / XLPE", massKg: 16, cost: 380 },
    { pn: "C1-7300", name: "LV battery", material: "Li-ion", massKg: 4.2, cost: 160 },
    { pn: "C1-7400", name: "Vehicle computer", material: "PCBA + Al", massKg: 3.4, cost: 900 },
    { pn: "C1-7500", name: "Camera module", material: "PCBA + glass", massKg: 0.12, cost: 28 },

    // Glazing, exterior and trim
    { pn: "C1-8000", name: "Glazing, exterior and trim", children: [["C1-8100", 1], ["C1-8200", 1], ["C1-8300", 1], ["C1-8400", 1], ["C1-8500", 1], ["C1-8600", 1]] },
    { pn: "C1-8100", name: "Windshield", material: "Laminated glass", massKg: 14.5, cost: 230 },
    { pn: "C1-8200", name: "Glass roof", material: "Laminated glass", massKg: 26, cost: 480 },
    { pn: "C1-8300", name: "Front fascia", material: "PP/EPDM-T20", massKg: 5.8, cost: 95 },
    { pn: "C1-8400", name: "Rear fascia", material: "PP/EPDM-T20", massKg: 5.1, cost: 82 },
    { pn: "C1-8500", name: "Headliner, carpets and trim", material: "PET / PP", massKg: 34, cost: 420 },
    { pn: "C1-8600", name: "Lighting set", material: "PC / LED", massKg: 9.5, cost: 650 },
  ],
};

const storage: ProgramDef = {
  code: "ESU2",
  name: "ESU-2 Storage Unit",
  description: "Outdoor stationary energy storage cabinet built from vehicle modules.",
  parts: [
    { pn: "E2-0000", name: "Storage unit, complete", children: [["E2-1000", 1], ["C1-2100", 16], ["C1-2400", 2], ["E2-2000", 1]] },
    { pn: "E2-1000", name: "Outdoor cabinet", material: "Galvanized steel", massKg: 310, cost: 1450 },
    { pn: "E2-2000", name: "Thermal system", children: [["E2-2100", 1], ["C1-2300", 16]] },
    { pn: "E2-2100", name: "Chiller", material: "Mixed", massKg: 42, cost: 980 },
  ],
};

export const programsSeed: ProgramDef[] = [crossover, storage];
