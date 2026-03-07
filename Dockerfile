# Stage 1: Build the Angular application
FROM node:20-alpine AS build

WORKDIR /app

COPY package*.json ./

RUN npm install

COPY . .

RUN npm run build

# Stage 2: Serve the application with Nginx
FROM nginx:stable-alpine AS final

COPY --from=build /app/dist/my-app/browser /usr/share/nginx/html

COPY nginx.prod.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
