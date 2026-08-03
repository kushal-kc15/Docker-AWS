#Build the fronted [dist folder]
#copy the dist folder content in backend/public folder

FROM node:24-alpine AS frontend-builder

COPY ./frontend /app

WORKDIR /app

RUN npm install

RUN npm run build

#build the backend [dist folder]
FROM node:24-alpine 

COPY ./backend /app

WORKDIR /app

RUN npm install


COPY --from=frontend-builder /app/dist app/public

CMD ["node", "server.js"]