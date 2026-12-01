-- SAMPLE contractor directory for development and App Review demos.
-- These are fictional businesses with 555 phone numbers. Replace them with real, verified contractors
-- in your area before launch (admins can edit the contractors table in the Supabase dashboard).
insert into public.contractors
  (name, category, city, state, rating, review_count, price_level, hourly_rate, services, response_time, years_experience, phone, email, licensed_insured, offers_emergency, badges)
values
  ('Sample: Harbor Plumbing Co.', 'Plumbing', 'Fairfield', 'CT', 4.8, 212, 2, 115,
   '[{"name":"Leak repair","low":150,"high":450},{"name":"Water heater install","low":1200,"high":2600}]', 'within 2 hours', 14,
   '203-555-0101', 'sample-harbor@example.com', true, true, '{"Top rated"}'),
  ('Sample: BrightLine Electric', 'Electrical', 'Bridgeport', 'CT', 4.7, 168, 3, 135,
   '[{"name":"Outlet repair","low":120,"high":300},{"name":"Panel upgrade","low":1800,"high":4000}]', 'same day', 11,
   '203-555-0102', 'sample-brightline@example.com', true, true, '{}'),
  ('Sample: Comfort Air HVAC', 'HVAC', 'Norwalk', 'CT', 4.6, 301, 2, 125,
   '[{"name":"AC tune-up","low":90,"high":180},{"name":"Furnace repair","low":200,"high":900}]', 'next day', 18,
   '203-555-0103', 'sample-comfortair@example.com', true, true, '{"Fast response"}'),
  ('Sample: Summit Roofing', 'Roofing', 'Stamford', 'CT', 4.5, 94, 3, null,
   '[{"name":"Shingle repair","low":350,"high":1200},{"name":"Full roof replacement","low":9000,"high":18000}]', 'within 2 days', 20,
   '203-555-0104', 'sample-summit@example.com', true, false, '{}'),
  ('Sample: Fix-It Fred Handyman', 'Handyman', 'Fairfield', 'CT', 4.9, 88, 1, 70,
   '[{"name":"Drywall patch","low":120,"high":350},{"name":"Fixture install","low":80,"high":200}]', 'within a day', 9,
   '203-555-0105', 'sample-fixitfred@example.com', true, false, '{"Best value"}'),
  ('Sample: Apex Appliance Repair', 'Appliance', 'Milford', 'CT', 4.4, 140, 2, 95,
   '[{"name":"Washer/dryer repair","low":150,"high":400},{"name":"Fridge repair","low":180,"high":550}]', 'within 2 days', 12,
   '203-555-0106', 'sample-apex@example.com', true, false, '{}'),
  ('Sample: Shoreline Pest Control', 'Pest Control', 'Westport', 'CT', 4.6, 77, 2, null,
   '[{"name":"Inspection","low":0,"high":150},{"name":"Rodent treatment","low":250,"high":600}]', 'next day', 15,
   '203-555-0107', 'sample-shoreline@example.com', true, false, '{}'),
  ('Sample: Keystone Builders', 'General Contractor', 'Trumbull', 'CT', 4.7, 59, 3, null,
   '[{"name":"Bathroom remodel","low":12000,"high":30000},{"name":"Water damage repair","low":2000,"high":9000}]', 'within a week', 22,
   '203-555-0108', 'sample-keystone@example.com', true, false, '{}');
