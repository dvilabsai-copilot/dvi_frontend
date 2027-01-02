// The request selection, not confirmation history, determines the checkmark.
export function elasticCatalogueCheckbox(input: {
  selected: boolean; newRequest: boolean; confirmed: boolean; savedInScope: boolean;
  keepAll: boolean; blocked: boolean; requestable: boolean; capacity: number;
}) {
  const { selected, newRequest, confirmed, savedInScope, keepAll, blocked, requestable, capacity } = input;
  return {
    checked: selected && (newRequest || confirmed),
    disabled: blocked || (confirmed
      ? keepAll || !savedInScope
      : (selected && !newRequest) || (!selected && (!requestable || capacity <= 0))),
  };
}
