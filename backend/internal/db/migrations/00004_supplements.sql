-- Supplements: a catalog of types + brands, the user's stack, and daily intakes.

-- +goose Up
CREATE TABLE supplement_categories (
    slug         text PRIMARY KEY,
    name         text NOT NULL,
    default_unit text NOT NULL,
    default_dose double precision NOT NULL,
    position     integer NOT NULL
);

CREATE TABLE supplement_brands (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    category_slug text NOT NULL REFERENCES supplement_categories (slug) ON DELETE CASCADE,
    name          text NOT NULL,
    position      integer NOT NULL,
    UNIQUE (category_slug, name)
);

INSERT INTO supplement_categories (slug, name, default_unit, default_dose, position) VALUES
    ('whey',         'Whey protein', 'scoop',   1, 0),
    ('creatine',     'Creatine',     'g',       5, 1),
    ('multivitamin', 'Multivitamin', 'tablet',  1, 2),
    ('omega3',       'Omega-3',      'capsule', 1, 3),
    ('vitamin',      'Vitamin',      'tablet',  1, 4),
    ('other',        'Other',        'g',       1, 5);

INSERT INTO supplement_brands (category_slug, name, position)
SELECT 'whey', name, ord - 1 FROM unnest(ARRAY[
    'Avvatar', 'TrueBasics', 'MuscleBlaze', 'Wellbeing Nutrition', 'The Whole Truth',
    'Optimum Nutrition (ON)', 'MyProtein', 'Nakpro', 'AS-IT-IS', 'Dymatize', 'Isopure',
    'Labrada', 'Ultimate Nutrition', 'GNC'
]) WITH ORDINALITY AS t(name, ord);

INSERT INTO supplement_brands (category_slug, name, position)
SELECT 'creatine', name, ord - 1 FROM unnest(ARRAY[
    'MuscleBlaze', 'Avvatar', 'TrueBasics', 'Wellbeing Nutrition', 'Optimum Nutrition (ON)',
    'AS-IT-IS', 'MyProtein', 'Nakpro', 'Wellcore', 'Bigmuscles Nutrition', 'Labrada', 'GNC'
]) WITH ORDINALITY AS t(name, ord);

INSERT INTO supplement_brands (category_slug, name, position)
SELECT 'multivitamin', name, ord - 1 FROM unnest(ARRAY[
    'HealthKart HK Vitals', 'TrueBasics', 'Wellbeing Nutrition', 'MuscleBlaze',
    'Optimum Nutrition (ON)', 'OZiva', 'Fast&Up', 'Carbamide Forte', 'Centrum', 'Revital H',
    'Himalaya', 'GNC'
]) WITH ORDINALITY AS t(name, ord);

INSERT INTO supplement_brands (category_slug, name, position)
SELECT 'omega3', name, ord - 1 FROM unnest(ARRAY[
    'HealthKart HK Vitals', 'TrueBasics', 'Wellbeing Nutrition', 'MuscleBlaze',
    'Carbamide Forte', 'Fast&Up', 'GNC'
]) WITH ORDINALITY AS t(name, ord);

-- The user's stack. "Removing" one archives it so past intakes keep their history.
CREATE TABLE user_supplements (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id       uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    category_slug text NOT NULL REFERENCES supplement_categories (slug),
    brand         text NOT NULL CHECK (length(brand) > 0),
    product_name  text,
    dose_amount   double precision NOT NULL CHECK (dose_amount > 0),
    dose_unit     text NOT NULL CHECK (dose_unit IN ('g', 'mg', 'ml', 'scoop', 'tablet', 'capsule')),
    kcal          integer CHECK (kcal >= 0),
    protein_g     double precision CHECK (protein_g >= 0),
    carbs_g       double precision CHECK (carbs_g >= 0),
    fat_g         double precision CHECK (fat_g >= 0),
    fiber_g       double precision CHECK (fiber_g >= 0),
    archived_at   timestamptz,
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX user_supplements_user_id_idx ON user_supplements (user_id) WHERE archived_at IS NULL;

-- One row per "taken". Dose and nutrition are copied at the time, so editing the
-- supplement later doesn't rewrite past days.
CREATE TABLE supplement_intakes (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id       uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    supplement_id uuid NOT NULL REFERENCES user_supplements (id) ON DELETE CASCADE,
    taken_at      timestamptz NOT NULL,
    dose_amount   double precision NOT NULL,
    dose_unit     text NOT NULL,
    kcal          integer,
    protein_g     double precision,
    carbs_g       double precision,
    fat_g         double precision,
    fiber_g       double precision,
    created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX supplement_intakes_user_taken_at_idx ON supplement_intakes (user_id, taken_at);

-- +goose Down
DROP TABLE supplement_intakes;
DROP TABLE user_supplements;
DROP TABLE supplement_brands;
DROP TABLE supplement_categories;
