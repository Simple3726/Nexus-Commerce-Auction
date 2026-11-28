FROM nginx:1.27-alpine

RUN rm -f /etc/nginx/conf.d/default.conf
COPY nginx.conf.template /etc/nginx/templates/default.conf.template

ENV USER_SERVICE_URL=http://host.docker.internal:8081
ENV CATALOG_SERVICE_URL=http://host.docker.internal:8082
ENV COMMERCE_SERVICE_URL=http://host.docker.internal:8083
ENV AUCTION_SERVICE_URL=http://host.docker.internal:8084
ENV NOTIFICATION_SERVICE_URL=http://host.docker.internal:8085
ENV FULFILLMENT_SERVICE_URL=http://host.docker.internal:8086
ENV MINIO_URL=http://host.docker.internal:9000

EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
