// Fixture: @southleft/al-react JSX usage. Each flagged line is a distinct violation the validator MUST catch.
import { ALButton, ALCard, ALBadge, ALTable, ALFancyThing } from '@southleft/al-react';

export function Bad({ rest, rows }) {
  return (
    <div>
      <ALButton variant="danger">Save</ALButton>        {/* invalid-enum: there is no "danger" variant */}
      <ALButton colour="red">Nope</ALButton>            {/* unknown-prop: colour */}
      <ALFancyThing>x</ALFancyThing>                    {/* unknown-component: not a real wrapper */}
      <ALButton hideText="maybe">m</ALButton>           {/* type-mismatch: hideText is boolean */}
      <ALButton isDisabled="false">Off?</ALButton>      {/* type-mismatch: the STRING "false" is truthy as a property */}
      <ALTable columns='[{"key":"sku"}]' />             {/* type-mismatch: a wrapper assigns the string, not an array */}

      {/* valid usages below — must NOT be flagged */}
      <ALButton variant="secondary" isDisabled onClick={() => {}} className="x">Ok</ALButton>
      <ALButton isDisabled={false} onClick={(e) => { if (e.detail > 1) { rest.go({ a: { b: 1 } }); } }}>Nested</ALButton>
      <ALTable columns={[{ key: 'sku', label: 'SKU' }]} data={rows.map((r) => ({ ...r }))} />
      <ALCard variant="bare" {...rest}>body</ALCard>
      <ALBadge variant="danger">3</ALBadge>
    </div>
  );
}
