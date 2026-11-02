# REST TODO backend
Estimated time: 5-7 hours  

In the second technical assignment you will expand the static webserver from the first assignment into a REST backend, and finish by deploying it as a Docker container.
That is, you will learn how to create and package a server that is easy to deploy in the cloud. As in the first assignment, you work **spec driven**: you describe what you want in a specification file, let your coding agent implement it, and iterate on the spec rather than on the code. The focus is to make you familiar with asynchronous requests from the client (the Fetch API), a simple persistency layer on the backend, and containerized deployment.

You will bring your own ToDo client from the first assignment and move it from browser storage to the server.

We expect the following going into the assignment:
- Completion of [the first assignment](static-todo-backend.md), including a working ToDo client and development environment
- Some programming experience
- Familiarity with solving issues arising in the installation process on their particular system configuration
- A way of doing LLM-assisted programming (e.g., through Claude Code or similar)

The assignment is individual and needs to be completed and approved for the student to attend the final exam.

## Learning goals
The assignment focuses on the following learning goals:

- Becoming familiar with the dynamic (REST) webserver implementation
- Understanding how REST webservers work and how the client asynchronously calls resources in the background using [the Fetch API](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API)
- Working with server-side data and a simple in-memory persistency layer
- Moving application state from the browser (localStorage) to the backend
- Choosing appropriate HTTP methods and status codes, and extending an API with a route of your own
- Writing a specification that describes an API contract precisely enough for an agent to implement it
- Reviewing and taking responsibility for code you did not write yourself
- Understanding the principles behind Docker and the common aspects of writing a Dockerfile
- Becoming familiar with the workflow of deploying a project using Docker and the gitlab.au.dk container registry
- Documenting a system so that others can build, run and deploy it without your help

## Assignment steps

### 1. Fork the project
Fork the [REST webserver](https://gitlab.au.dk/exsys-2026/examples/rest-todo-server-java) and clone it to your own machine. Follow the installation instructions in the repository's `README.md`.

Take your time to review the code before you write anything. Notice in particular:
- `staticFiles.externalLocation("client/public/")` and `Path.of("client/todo.html")` — the server expects a `client` folder that is **not** in the repository, so it cannot serve anything until you add one.
- `generateTodoList()` and the `todoList` JSONArray that acts as the persistency layer for the running server. Notice that the seeded todo objects only have `id` and `todo` — there is no `done` field yet.
- the three route handlers (`get("/todo")`, `post("/todo")`, `delete("/todo/:id")`) that are left unimplemented and will not even compile as they stand. You will add a fourth route yourself.

Read up on [Spark](https://web.archive.org/web/20230603211742/http://sparkjava.com/documentation) and the `org.json` classes so that you can review what your agent produces.

### 2. Bring your client
Copy the ToDo client you built in the first assignment into the `client` folder of this project, in the same structure the server expects (`client/todo.html` and the CSS/JavaScript in `client/public/`).

Note that you cannot run the server yet: the three unimplemented handlers do not compile. Adding the client files is simply the first of the two things standing between you and a running server.

Your client currently keeps its state in `localStorage`. In this assignment it has to get its state from the server instead. Note that your client can already toggle items as done — that feature must keep working, which means the done state also has to live on the server.

### 3. Write the specification
Bring the `SPEC.md` from your first assignment into this project and extend it — this is the central task of the assignment. The spec must now describe a client **and** a server, and in particular the contract between them.

At a minimum your spec has to state, for each of the four endpoints, the method, the path, what the request body looks like, what the response body looks like and what status code is returned:

- GET `/todo` — returns all todos as a JSON array
- POST `/todo` — receives a new todo, adds it to the list with a correct and unique id, and returns the created object
- PUT `/todo/:id` — sets the done state of an existing todo and returns the updated object
- DELETE `/todo/:id` — removes the todo with the given id and answers with status code 204 (no content)

The skeleton only provides GET, POST and DELETE. The PUT route is one you add yourself, and it is what keeps the toggle feature from the first assignment alive. You also have to decide what a todo object looks like now that it needs a done state — `generateTodoList()` does not produce one, so the seeded todos have to be brought in line with whatever your spec says.

It also has to describe the client side: which user action triggers which request, what the client does with the response, that done items are still sorted to the bottom of the list, and that `localStorage` is no longer the source of truth.

Be explicit about the things an agent will otherwise guess at:
- what fields a todo object has, and which of them the client may send
- how ids are assigned, what happens if the list is empty, and whether ids are reused after a delete
- what the server does with a request for an id that does not exist, or an id that is not a number
- what the server does with an empty or malformed todo text
- what the client does when a request fails
- that the todo list lives in memory in the running server

A good spec is one where you could hand it to a different agent, or a fellow student, and get a system that still fits your client. Write it in that spirit.

### 4. Implement from the spec
Have your agent implement the spec: both the Spark handlers on the backend — including the PUT route you added — and the [Fetch API](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API) calls on the client that replace the `localStorage` code.

Work on one endpoint at a time, in the order GET, POST, PUT, DELETE, and keep the spec as the source of truth:

1. Let the agent implement the part of the spec you are working on.
2. Run `gradle todo` and use the app at `http://localhost:8080`, with the devtools Network tab open. The project will not compile until all three skeleton handlers return something, so you may need a placeholder in the ones you have not reached yet.
3. When something is wrong or underspecified, **fix `SPEC.md` first**, then have the agent implement from the updated spec. Do not patch the code behind the spec's back.
4. Review the diff. If you cannot explain a line to your TA, it does not go in the commit.

Make sure you understand, not just the agent, how Spark handles requests, what `req` and `res` are, how you read the request body and route parameters (`req.body()`, `req.params(":id")`), how status codes and content type are set, and how `JSONArray` and `JSONObject` parse and produce JSON.

Test your code. Add a todo, reload the page, toggle a todo done and reload again, delete a todo, open the app in two browser tabs, restart the server, toggle or delete a todo that does not exist, post an empty todo, and call an endpoint with a non-numeric id. Each time you find a case your spec does not cover, that is a spec bug. Edit the spec to fix it there.

Note what happens to your todos when the server restarts, and be ready to explain to your TA why.

### 5. Review and commit the solution
Review the final code as a whole, not diff by diff, but as a piece of software you are handing over. Look for leftovers: dead code, unused endpoints, debug printouts, leftover `localStorage` calls, commented-out attempts, dependencies the agent added without asking. Check that the code and `SPEC.md` still agree with each other.

Commit the solution together with your `client` folder and the updated `SPEC.md`. Then clone the repo into a fresh folder, run `gradle todo`, and verify that it really works from a clean checkout — this is where forgotten or ignored client files show up. Do not move on to the next step until this works.

### 6. Deploy the server with Docker
With a working REST server, the last part of the assignment is to package it so it can run somewhere other than your own machine. We use Docker to deploy our interactive systems to a virtual machine later in the course, so this step makes sure you can deploy your project.

#### 6.1 Get familiar with Docker
Start by revisiting Henrik Bærbak's slides on virtualization and containerization from Software Engineering and Architecture (week 14). Then consult the [Docker documentation](https://docs.docker.com/get-started/overview/) for the basic terminology. [Install Docker](https://docs.docker.com/desktop/) on your machine.

For Java specifically, work through these two:

- [Containerize a Java application](https://docs.docker.com/language/java/containerize/) — Docker's own Java guide. Read it for the overall workflow and the anatomy of a Java Dockerfile, but note that it builds a Spring Boot project with Maven. We use plain Spark and Gradle, so you cannot copy it line by line.
- [Multi-stage builds](https://docs.docker.com/build/building/multi-stage/) — the more important one. It explains how one stage can compile your code while a second, much smaller stage only runs the result. The examples are in Go, but the principle is the one you need.

Make sure you can explain, in your own words, the difference between an image and a container, between a container and a virtual machine, and what a multi-stage build buys you.

#### 6.2 Write a Dockerfile
Write a `Dockerfile` for your ToDo server. Broadly, it has to:

- Start from a base image
- Get your source, your client files and your dependencies into the image
- Compile the project
- Define the command that starts the server when the container runs

We recommend against using `docker init`, as it generates an incorrect Dockerfile for Java projects. Henrik Bærbak's SWEA slides from week 14 have a walkthrough of a Java Dockerfile with Gradle.

One practical note on base images, since Java's image landscape is littered with dead ends: the `openjdk` images are deprecated and `adoptopenjdk` is discontinued. Use [`eclipse-temurin`](https://hub.docker.com/_/eclipse-temurin) for Java and [`gradle`](https://hub.docker.com/_/gradle) if you want Gradle preinstalled.

Every image name carries a tag after the colon, as in `eclipse-temurin:21-jre`, and the tag decides which version you get. Name the version you actually develop with rather than taking whatever is newest: `eclipse-temurin:21-jre` and not `eclipse-temurin:latest`. Otherwise your image quietly changes the day the maintainers release a new version, and a build that worked last week breaks for reasons that have nothing to do with your code. The available tags are listed on each image's Docker Hub page.

You are allowed to change `build.gradle` if your approach to building the image calls for it. The build script you forked is set up for running the server from your own machine with `gradle todo`, and that is not necessarily the most convenient way to package it. Think about what actually has to be present in the final image in order to start the server, and whether the tooling you need to *build* the project also needs to be there to *run* it.

Watch out for the `client` folder. The server reads `client/todo.html` and serves `client/public/` from the **working directory** of the running process, so the client files have to end up inside the image and the working directory has to be set accordingly. A container that builds fine but answers 500 on `/` is almost always this. If you build in several stages, remember that the client files are not something you compile — they are needed in the stage that actually runs the server.

Finally, add a `.dockerignore` file. Everything in the folder you build from is sent to the Docker daemon as build context, and your local `build/` and `.gradle/` folders have no business inside the image. Keeping them out makes builds faster and avoids confusing results from stale local artefacts.

#### 6.3 Test your image
Verify that everything works (commands may vary depending on your project and filenames):

- **Build:** `docker build -t todo-server .` or `docker build -t todo-server -f <dockerfilename> .`
- **Run:** `docker run -d -p 8080:8080 todo-server`
- **Test:** go to `localhost:8080` and check that your ToDo app is running — not just the page, but adding, toggling and deleting todos

Check the size of your image with `docker images`. Compare it to what the server actually needs to run, and be ready to explain to your TA why your image is the size it is and what your base image choice had to do with it.

If you drop the detach flag `-d`, you can see the output of the process while it runs. Handy for debugging.

When running a container we need to consider the mapping between the server _inside_ the container and connecting to it from the outside. Make sure you understand the difference between:

- `-p 8080:8080` _as a docker run config_
- `--network=host` _as a docker run config_
- `0.0.0.0` versus `localhost` versus `127.0.0.1` _on our server_

#### 6.4 Build and push to gitlab.au.dk
When the image works locally, push it to your gitlab.au.dk container registry. Read [the documentation](https://docs.gitlab.com/ee/user/packages/container_registry/), in particular on [authentication](https://docs.gitlab.com/ee/user/packages/container_registry/#authenticate-with-the-container-registry) — you will likely need a personal access token with the right permissions.

- **Login:** `docker login registry.gitlab.au.dk -u <gitlab username> -p <personal access token>`
- **Build:** `docker build -t registry.gitlab.au.dk/<username>/<project> .`
- **Push:** `docker push registry.gitlab.au.dk/<username>/<project>`

Notice the `.` at the end of the build command.

To download and run the container on another computer (or locally), use:
`docker run -d -p 8080:8080 registry.gitlab.au.dk/<username>/<project>`

You may have to log in first from that machine.

#### 6.5 Document the containerization
An image nobody can run is not a deployment. Your repository must explain itself, so update the `README.md` you inherited from the fork. It describes the project as you found it: a server with three unimplemented handlers and no way to deploy it. By now none of that is true any more.

The `README.md` has to cover:

- **What the project is** and what the API does, with a short table or list of the four endpoints
- **Running it locally** with Gradle, including which Java and Gradle versions you used
- **Building the image**, with the exact `docker build` command for this project
- **Running the container**, with the exact `docker run` command, which port it exposes and on which address the app is then reachable
- **Pulling and running the published image** from `registry.gitlab.au.dk`, including that the reader may need to log in first
- **Known limitations**, in particular that todos live in memory and are lost when the container is restarted or replaced

If you changed `build.gradle` for the sake of the image, say so and say why. The next person to touch the project should not have to reverse-engineer that decision.

In addition, comment your `Dockerfile` so that each stage or instruction that is not obvious says _why_ it is there — the base image choice, the working directory, what is copied and what is deliberately not, the contents of your `.dockerignore`, and the exposed port.

Finally, add a short **Deployment** section to your `SPEC.md`, stating which port the server listens on, which address it binds to inside the container, and that the client files must be present in the working directory of the running process. The spec should describe the system as deployed, not just as it runs on your laptop.

Write all of this for a reader who has your repository and Docker installed, and nothing else. The test is simple: a fellow student should be able to get your app running by following your `README.md` alone.

#### 6.6 Commit and push everything
Commit and push the whole solution, the backend, your `client` folder, `SPEC.md`, the `Dockerfile`, `.dockerignore` and the updated `README.md`, to your repository. Make sure the image in the registry is built from the code that is actually on `master`.

Then test: clone your repository into a fresh folder, follow your own `README.md` from top to bottom without using anything you remember, and see whether it actually works. Fix whatever you had to improvise.

### 7. Hand in the assignment
To complete the assignment, you need to demonstrate your ToDo app to your TA and answer questions they might have, both running locally and running from your container. Expect to be asked to explain any line in your backend and in your `Dockerfile`, to walk through how your `SPEC.md` evolved, and to have your TA start the app by following your `README.md`.

## Resources
- [MDN: Fetch API](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API)
- [MDN: An overview of HTTP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Overview)
- [MDN: HTTP response status codes](https://developer.mozilla.org/en-US/docs/Web/HTTP/Status)
- [Wikipedia: REST](https://en.wikipedia.org/wiki/REST)
- [Spark Framework documentation](https://web.archive.org/web/20230603211742/http://sparkjava.com/documentation) and [reference](https://javadoc.io/doc/com.sparkjava/spark-core/latest/index.html)
- [org.json javadoc](https://javadoc.io/doc/org.json/json/latest/index.html)
- [How to write a good spec for AI agents](https://addyosmani.com/blog/good-spec/)
- [Docker: get started / overview](https://docs.docker.com/get-started/overview/)
- [Docker: containerize a Java application](https://docs.docker.com/language/java/containerize/) (Maven based)
- [Docker: multi-stage builds](https://docs.docker.com/build/building/multi-stage/)
- [Docker: language specific guides](https://docs.docker.com/language/) (if you are not using Java)
- [GitLab container registry](https://docs.gitlab.com/ee/user/packages/container_registry/)
- [Docker: Dockerfile reference](https://docs.docker.com/reference/dockerfile/)
- [Docker: best practices for writing Dockerfiles](https://docs.docker.com/develop/develop-images/dockerfile_best-practices/)
- [Docker Hub: eclipse-temurin](https://hub.docker.com/_/eclipse-temurin) and [gradle](https://hub.docker.com/_/gradle) images
- [Make a README](https://www.makeareadme.com/)

## Other programming languages & development environments
We recommend using Java for development of webservers in this course. However, if you and your teammates are confident that another programming language is more suitable, you are allowed to implement this and the following technical assignments in a different language, specifically, [Python](https://www.python.org/downloads/), [NodeJS](https://nodejs.org/en/), or [Golang](https://go.dev/learn/).

Note that when choosing any language other than Java, support from TAs can be limited. Please consult with your TA before making the decision.
