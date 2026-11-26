import type { MigrationInterface, QueryRunner } from 'typeorm';

export class Initial1760000000000 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(`
      CREATE EXTENSION IF NOT EXISTS btree_gist;
      CREATE TABLE business (
        id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        name text NOT NULL, slogan text NOT NULL DEFAULT '', description text NOT NULL DEFAULT '',
        phone text NOT NULL DEFAULT '', whatsapp text NOT NULL DEFAULT '', instagram text NOT NULL DEFAULT '',
        address text NOT NULL, maps_url text NOT NULL, logo text, hero text,
        accent text NOT NULL DEFAULT '#C5A572', dark text NOT NULL DEFAULT '#101010',
        policy text NOT NULL DEFAULT '', faq jsonb NOT NULL DEFAULT '[]',
        auto_confirm boolean NOT NULL DEFAULT true,
        preparation integer NOT NULL DEFAULT 5 CHECK (preparation BETWEEN 0 AND 60),
        min_notice integer NOT NULL DEFAULT 60 CHECK (min_notice BETWEEN 0 AND 10080),
        max_days integer NOT NULL DEFAULT 30 CHECK (max_days BETWEEN 1 AND 365),
        loyalty_visits integer NOT NULL DEFAULT 0 CHECK (loyalty_visits >= 0),
        loyalty_reward text NOT NULL DEFAULT '', demo boolean NOT NULL DEFAULT false
      );
      CREATE TABLE barber (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), business_id integer NOT NULL REFERENCES business,
        name text NOT NULL, specialty text NOT NULL DEFAULT '', image text, active boolean NOT NULL DEFAULT true
      );
      CREATE TABLE account (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), business_id integer NOT NULL REFERENCES business,
        barber_id uuid REFERENCES barber, email text UNIQUE NOT NULL, name text NOT NULL, password_hash text NOT NULL,
        role text NOT NULL CHECK (role IN ('owner','barber')), active boolean NOT NULL DEFAULT true,
        CHECK (role = 'owner' OR barber_id IS NOT NULL)
      );
      CREATE TABLE session (
        digest text PRIMARY KEY, account_id uuid NOT NULL REFERENCES account ON DELETE CASCADE,
        expires_at timestamptz NOT NULL
      );
      CREATE INDEX session_expiry ON session(expires_at);
      CREATE TABLE rate_limit (
        bucket text PRIMARY KEY, hits integer NOT NULL, expires_at timestamptz NOT NULL
      );
      CREATE TABLE hours (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), business_id integer NOT NULL REFERENCES business,
        barber_id uuid REFERENCES barber, weekday integer NOT NULL CHECK (weekday BETWEEN 0 AND 6),
        open_min integer NOT NULL CHECK (open_min BETWEEN 0 AND 1439),
        close_min integer NOT NULL CHECK (close_min BETWEEN 1 AND 1440),
        CHECK (open_min < close_min),
        EXCLUDE USING gist (business_id WITH =, (coalesce(barber_id,'00000000-0000-0000-0000-000000000000')) WITH =,
          weekday WITH =, int4range(open_min,close_min,'[)') WITH &&)
      );
      CREATE TABLE client (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), business_id integer NOT NULL REFERENCES business,
        name text NOT NULL, phone text NOT NULL, image text, notes text NOT NULL DEFAULT '',
        UNIQUE (business_id, phone)
      );
      CREATE TABLE service (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), business_id integer NOT NULL REFERENCES business,
        name text NOT NULL, description text NOT NULL DEFAULT '', category text NOT NULL DEFAULT '',
        price integer NOT NULL CHECK (price >= 0), minutes integer NOT NULL CHECK (minutes BETWEEN 5 AND 720),
        position integer NOT NULL DEFAULT 0, image text, active boolean NOT NULL DEFAULT true,
        addon boolean NOT NULL DEFAULT false
      );
      CREATE TABLE barber_service (
        barber_id uuid REFERENCES barber ON DELETE CASCADE, service_id uuid REFERENCES service ON DELETE CASCADE,
        PRIMARY KEY (barber_id, service_id)
      );
      CREATE TABLE service_addon (
        service_id uuid REFERENCES service ON DELETE CASCADE, addon_id uuid REFERENCES service ON DELETE CASCADE,
        PRIMARY KEY (service_id, addon_id), CHECK (service_id <> addon_id)
      );
      CREATE TABLE service_incompatibility (
        service_id uuid REFERENCES service ON DELETE CASCADE, other_id uuid REFERENCES service ON DELETE CASCADE,
        PRIMARY KEY (service_id, other_id), CHECK (service_id <> other_id)
      );
      CREATE TABLE calendar_entry (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), business_id integer NOT NULL REFERENCES business,
        barber_id uuid NOT NULL REFERENCES barber, kind text NOT NULL CHECK (kind IN ('appointment','block')),
        starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL, occupied_until timestamptz NOT NULL,
        blocking boolean NOT NULL DEFAULT true, reason text NOT NULL DEFAULT '',
        CHECK (starts_at < ends_at AND ends_at <= occupied_until),
        EXCLUDE USING gist (barber_id WITH =, tstzrange(starts_at,occupied_until,'[)') WITH &&) WHERE (blocking)
      );
      CREATE INDEX calendar_business_time ON calendar_entry(business_id, starts_at);
      CREATE TABLE appointment (
        id uuid PRIMARY KEY REFERENCES calendar_entry, client_id uuid NOT NULL REFERENCES client,
        code text NOT NULL UNIQUE, token_digest text NOT NULL UNIQUE,
        status text NOT NULL CHECK (status IN ('pending','confirmed','arrived','in_progress','completed','cancelled','no_show')),
        source text NOT NULL CHECK (source IN ('web','phone','walk_in')),
        created_at timestamptz NOT NULL DEFAULT now(), reminded_at timestamptz,
        promotion_name text, discount integer NOT NULL DEFAULT 0 CHECK (discount >= 0)
      );
      CREATE INDEX appointment_client ON appointment(client_id);
      CREATE TABLE appointment_line (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), appointment_id uuid NOT NULL REFERENCES appointment,
        service_id uuid NOT NULL REFERENCES service, name text NOT NULL, price integer NOT NULL CHECK (price >= 0),
        minutes integer NOT NULL CHECK (minutes > 0)
      );
      CREATE TABLE product (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), business_id integer NOT NULL REFERENCES business,
        name text NOT NULL, description text NOT NULL DEFAULT '', category text NOT NULL DEFAULT '',
        cost integer NOT NULL CHECK (cost >= 0), price integer NOT NULL CHECK (price >= 0),
        stock integer NOT NULL DEFAULT 0 CHECK (stock >= 0), minimum integer NOT NULL DEFAULT 0 CHECK (minimum >= 0),
        image text, active boolean NOT NULL DEFAULT true
      );
      CREATE TABLE pickup_order (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), business_id integer NOT NULL REFERENCES business,
        client_id uuid NOT NULL REFERENCES client, code text NOT NULL UNIQUE,
        status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','ready','collected','cancelled')),
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE order_line (
        order_id uuid REFERENCES pickup_order, product_id uuid REFERENCES product, name text NOT NULL,
        quantity integer NOT NULL CHECK(quantity > 0), price integer NOT NULL CHECK(price >= 0),
        PRIMARY KEY(order_id, product_id)
      );
      CREATE TABLE cash_session (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), business_id integer NOT NULL REFERENCES business,
        opened_by uuid NOT NULL REFERENCES account, opened_at timestamptz NOT NULL DEFAULT now(),
        opening integer NOT NULL CHECK (opening >= 0), closed_at timestamptz, counted integer,
        expected bigint, closed_by uuid REFERENCES account
      );
      CREATE UNIQUE INDEX one_open_cash ON cash_session(business_id) WHERE closed_at IS NULL;
      CREATE TABLE sale (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), business_id integer NOT NULL REFERENCES business,
        account_id uuid NOT NULL REFERENCES account, client_id uuid REFERENCES client,
        appointment_id uuid REFERENCES appointment, order_id uuid REFERENCES pickup_order,
        cash_id uuid NOT NULL REFERENCES cash_session, code text NOT NULL UNIQUE,
        total integer NOT NULL CHECK (total >= 0), discount integer NOT NULL CHECK (discount >= 0),
        created_at timestamptz NOT NULL DEFAULT now(), void_at timestamptz, void_reason text, void_cash_id uuid REFERENCES cash_session,
        request_key uuid NOT NULL UNIQUE
      );
      CREATE UNIQUE INDEX one_appointment_charge ON sale(appointment_id) WHERE appointment_id IS NOT NULL AND void_at IS NULL;
      CREATE UNIQUE INDEX one_order_charge ON sale(order_id) WHERE order_id IS NOT NULL AND void_at IS NULL;
      CREATE INDEX sale_business_time ON sale(business_id,created_at);
      CREATE TABLE sale_line (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), sale_id uuid NOT NULL REFERENCES sale,
        service_id uuid REFERENCES service, product_id uuid REFERENCES product,
        name text NOT NULL, quantity integer NOT NULL CHECK (quantity > 0),
        price integer NOT NULL CHECK (price >= 0), unit_cost integer NOT NULL CHECK (unit_cost >= 0),
        CHECK (num_nonnulls(service_id,product_id) = 1)
      );
      CREATE TABLE payment (
        sale_id uuid REFERENCES sale, method text CHECK (method IN ('cash','transfer','card')),
        amount integer NOT NULL CHECK (amount >= 0), PRIMARY KEY (sale_id, method)
      );
      CREATE TABLE stock_movement (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), product_id uuid NOT NULL REFERENCES product,
        account_id uuid NOT NULL REFERENCES account, sale_id uuid REFERENCES sale,
        quantity integer NOT NULL CHECK(quantity <> 0), reason text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX stock_by_product ON stock_movement(product_id, created_at);
      CREATE TABLE expense (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), business_id integer NOT NULL REFERENCES business,
        account_id uuid NOT NULL REFERENCES account, cash_id uuid REFERENCES cash_session,
        amount integer NOT NULL CHECK(amount > 0), category text NOT NULL, description text NOT NULL,
        method text NOT NULL CHECK (method IN ('cash','transfer','card')), created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE promotion (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), business_id integer NOT NULL REFERENCES business,
        title text NOT NULL, description text NOT NULL, kind text NOT NULL CHECK(kind IN ('percent','fixed','package','loyalty')),
        amount integer NOT NULL CHECK(amount >= 0), starts_on date NOT NULL, ends_on date NOT NULL,
        weekdays integer[] NOT NULL DEFAULT '{}', featured boolean NOT NULL DEFAULT false, active boolean NOT NULL DEFAULT true,
        CHECK (starts_on <= ends_on), CHECK (kind <> 'percent' OR amount BETWEEN 1 AND 100)
      );
      CREATE TABLE promotion_service (
        promotion_id uuid REFERENCES promotion ON DELETE CASCADE, service_id uuid REFERENCES service,
        PRIMARY KEY (promotion_id, service_id)
      );
      CREATE TABLE gallery (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), business_id integer NOT NULL REFERENCES business,
        title text NOT NULL, category text NOT NULL, image text NOT NULL, position integer NOT NULL DEFAULT 0
      );
      CREATE TABLE notification (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), business_id integer NOT NULL REFERENCES business,
        barber_id uuid REFERENCES barber, message text NOT NULL, href text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX notification_recent ON notification(business_id, created_at DESC);
      CREATE TABLE notification_read (
        notification_id uuid REFERENCES notification ON DELETE CASCADE, account_id uuid REFERENCES account ON DELETE CASCADE,
        PRIMARY KEY(notification_id,account_id)
      );
      CREATE TABLE audit (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, business_id integer NOT NULL REFERENCES business,
        account_id uuid REFERENCES account, event text NOT NULL, entity text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
      );
      INSERT INTO business (name, slogan, address, maps_url)
      VALUES ('Yeiker Barber Shop','Cada detalle cuenta.','Santiago de los Caballeros, República Dominicana',
        'https://www.google.com/maps?q=19.4911525,-70.7178146');
    `);
  }
  async down(q: QueryRunner) {
    await q.query(`DROP TABLE audit, notification_read, notification, gallery, promotion_service, promotion,
      expense, stock_movement, payment, sale_line, sale, cash_session, order_line, pickup_order, product,
      appointment_line, appointment, calendar_entry, service_incompatibility, service_addon, barber_service,
      service, client, hours, rate_limit, session, account, barber, business`);
  }
}
