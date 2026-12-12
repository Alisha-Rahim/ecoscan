-- Seed data for public.material_rules covering all 7 waste categories
insert into public.material_rules (category, recyclable, biodegradable, bin_color, disposal_tip)
values
  ('plastic', true, false, 'Blue', 'Rinse containers and remove caps before placing in the blue recycling bin.'),
  ('paper', true, true, 'Blue', 'Keep paper clean and dry, and flatten cardboard boxes before recycling.'),
  ('metal', true, false, 'Blue', 'Rinse cans and tins before recycling; watch for sharp edges.'),
  ('glass', true, false, 'Green', 'Rinse bottles and jars, remove lids, and do not mix in ceramics.'),
  ('biodegradable', false, true, 'Brown', 'Place food scraps and yard waste in the compost or organics bin.'),
  ('electronic', true, false, 'Purple (E-Waste)', 'Take to a certified e-waste drop-off point; never place in household bins.'),
  ('hazardous', false, false, 'Red (Special Drop-Off)', 'Special drop-off only at a hazardous waste facility; keep in original container.')
on conflict (category) do update set
  recyclable = excluded.recyclable,
  biodegradable = excluded.biodegradable,
  bin_color = excluded.bin_color,
  disposal_tip = excluded.disposal_tip;

-- Placeholder rewards for public.rewards
insert into public.rewards (name, description, points_required)
select v.name, v.description, v.points_required
from (
  values
    ('Reusable Tote Bag', 'Foldable organic cotton tote bag for plastic-free shopping.', 100),
    ('Bamboo Cutlery Set', 'Travel-friendly bamboo fork, spoon, knife, and pouch.', 150),
    ('Stainless Steel Bottle', 'Insulated 500ml reusable water bottle.', 300),
    ('Plant a Tree Donation', 'Fund planting one native tree through our community partner.', 500)
) as v(name, description, points_required)
where not exists (
  select 1 from public.rewards r where r.name = v.name
);
