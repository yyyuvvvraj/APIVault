-- Add catalogue categories. Existing rows with the same slug are left as they are.
INSERT INTO "Category" ("id", "slug", "name", "description", "updatedAt") VALUES
  (gen_random_uuid(), 'transportation', 'Transportation', 'Flights, transit, vehicles, and shipping.', CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'health', 'Health', 'Medical, nutrition, fitness, and public health data.', CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'sports', 'Sports', 'Scores, fixtures, teams, and player statistics.', CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'shopping', 'Shopping', 'Products, prices, stores, and e-commerce.', CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'jobs', 'Jobs', 'Job listings, hiring, and salary data.', CURRENT_TIMESTAMP)
ON CONFLICT ("slug") DO NOTHING;
