-- Drop brands we don't want to suggest, from every category.
-- user_supplements.brand is plain text, so supplements already saved with these keep their brand.

-- +goose Up
DELETE FROM supplement_brands
WHERE name IN ('GNC', 'AS-IT-IS', 'Dymatize', 'Isopure', 'Labrada', 'Ultimate Nutrition');

-- +goose Down
INSERT INTO supplement_brands (category_slug, name, position) VALUES
    ('whey',         'AS-IT-IS',           8),
    ('whey',         'Dymatize',           9),
    ('whey',         'Isopure',            10),
    ('whey',         'Labrada',            11),
    ('whey',         'Ultimate Nutrition', 12),
    ('whey',         'GNC',                13),
    ('creatine',     'AS-IT-IS',           5),
    ('creatine',     'Labrada',            10),
    ('creatine',     'GNC',                11),
    ('multivitamin', 'GNC',                11),
    ('omega3',       'GNC',                6)
ON CONFLICT (category_slug, name) DO NOTHING;
