// Mean kinetic temperature (USP <1079.2>): one number for the heat stress of a whole record.

const GAS_CONSTANT = 8.314472; // J/(mol·K)
export const DEFAULT_ACTIVATION_ENERGY = 83144.72; // J/mol, the conventional default

export function meanKineticTemperature(tempsC, activationEnergy = DEFAULT_ACTIVATION_ENERGY) {
  const k = activationEnergy / GAS_CONSTANT;
  const mean = tempsC.reduce((sum, c) => sum + Math.exp(-k / (c + 273.15)), 0) / tempsC.length;
  return k / -Math.log(mean) - 273.15;
}
