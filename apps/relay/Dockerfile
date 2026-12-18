FROM docker.io/library/golang:1.27.5-alpine AS builder
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY cmd ./cmd
COPY internal ./internal
RUN CGO_ENABLED=0 go build -trimpath -o /relay ./cmd/relay

FROM scratch
COPY --from=builder /relay /relay
ENTRYPOINT ["/relay"]
