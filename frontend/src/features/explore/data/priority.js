// The 3 parameters for Explore search, in the default order (most important
// first). Same names as the backend's ?order= values.
export const PRIORITY_LABELS = { area: 'Floor area', storeys: 'Storeys', budget: 'Budget' };
export const DEFAULT_PRIORITY = ['area', 'storeys', 'budget'];

// Every order of the 3, for the Priority dropdown. The default is listed first.
export const PRIORITY_ORDERS = [
  ['area', 'storeys', 'budget'],
  ['area', 'budget', 'storeys'],
  ['storeys', 'area', 'budget'],
  ['storeys', 'budget', 'area'],
  ['budget', 'area', 'storeys'],
  ['budget', 'storeys', 'area'],
];
