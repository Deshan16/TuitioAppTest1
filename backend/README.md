# Tuition backend

Needs Go 1.22+ and PostgreSQL 13+.

    sudo -u postgres createuser --pwprompt tuition
    sudo -u postgres createdb -O tuition tuition
    export DATABASE_URL='postgres://tuition:YOUR_PASSWORD@localhost:5432/tuition'
    psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -1 -f migrations/000001_init.up.sql
    psql "$DATABASE_URL" -c "INSERT INTO grade (grade_name) VALUES ('Grade 10')"
    go mod tidy
    go run ./cmd/api

Try it:

    curl -X POST localhost:8080/api/v1/students \
      -d '{"name":"Test Student","grade_id":1,"mobiles":["0771234567"]}'
    curl localhost:8080/api/v1/students
