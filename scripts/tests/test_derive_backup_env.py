import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from derive_backup_env import derive, passfile_line


class DeriveBackupEnvTests(unittest.TestCase):
    def test_uses_the_direct_neon_host(self):
        values = derive("postgresql://owner:pw@ep-cool-1-pooler.ap-southeast-1.aws.neon.tech/apivault?sslmode=require")
        self.assertEqual(values["PGHOST"], "ep-cool-1.ap-southeast-1.aws.neon.tech")
        self.assertEqual(values["PGPORT"], "5432")
        self.assertEqual(values["PGDATABASE"], "apivault")

    def test_other_hosts_are_left_alone(self):
        self.assertEqual(derive("postgres://u:p@db-pooler.example.test:6000/app")["PGHOST"], "db-pooler.example.test")

    def test_decodes_and_escapes_the_password(self):
        values = derive("postgres://u:a%3Ab%5Cc@db.example.test:6000/app")
        self.assertEqual(values["PGPASSWORD"], "a:b\\c")
        self.assertEqual(passfile_line(values), "db.example.test:6000:app:u:a\\:b\\\\c")

    def test_rejects_incomplete_or_unsafe_urls(self):
        for url in ("", "mysql://u:p@h/db", "postgres://u@h/db", "postgres://u:p@h/", "postgres://u:p%0Ax@h/db"):
            with self.subTest(url=url), self.assertRaises(ValueError):
                derive(url)


if __name__ == "__main__":
    unittest.main()
